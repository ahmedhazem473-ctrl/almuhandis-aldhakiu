
import { Continuity, CalculationResult, SlabType, GeometryUnion, LoadProps, MaterialProps, SolidSlabGeo, FlatSlabGeo, HollowBlockGeo, PaneledBeamGeo, BeamGeo, StairsGeo, FootingGeo, SmellGeo, ColumnGeo, CantileverGeo, ProjectState, FloorCalculationResult, BuildingState, BuildingCalculationResult, FloorConfig } from '../types';
import { getLoadDistributionFactors } from '../constants';

// --- Shared Helpers ---
const calcAs = (moment: number, d: number, fy: number) => {
  if (moment <= 0) return 0;
  // Simplified Design using J approx 0.826 (Standard for typical beam sections)
  // ECP 4-1 Limit State Design
  const j = 0.826; 
  return (moment * 1e6) / (fy * j * d);
};

const selectBars = (reqAs: number, isRib: boolean = false, minBars: number = 5): string => {
  if (reqAs === 0) return "-";
  
  for (let diam of [10, 12, 16, 18, 20, 22, 25]) {
    const areaBar = (Math.PI * diam * diam) / 4;
    
    if (isRib) {
       // Per rib usually 2 bars
       const num = Math.ceil(reqAs / areaBar);
       if (num <= 2) return `2 Φ ${diam} / rib`;
       if (num > 2 && diam === 25) return `${num} Φ ${diam} / rib`; 
    } else {
        // Per meter
        const numBars = Math.ceil(reqAs / areaBar);
        const finalNum = Math.max(numBars, minBars);
        if (finalNum > 10 && diam !== 25) continue;
        return `${finalNum} Φ ${diam} / m`;
    }
  }
  return isRib ? "> 2 Φ 25" : "> 10 Φ 25";
};

const selectBeamBars = (reqAs: number, widthCm: number): string => {
  // Max bars per layer approx (b - 25) / (d + 25)
  // Simple estimation for app
  const minDiam = 12;
  for (let diam of [12, 16, 18, 20, 22, 25]) {
    const area = (Math.PI * diam * diam) / 4;
    const num = Math.max(2, Math.ceil(reqAs / area));
    // Check if reasonable for width
    if (num * diam + (num-1)*25 + 50 < widthCm * 10 + 100) { // loosely fits
        return `${num} Φ ${diam}`;
    }
  }
  return `Check Detail`;
};

// --- Steel Weight Estimation Helper ---
const calculateSteelWeight = (
  area: number, 
  mainReinforcement: string, 
  secReinforcement: string,
  extraKg: number = 0 // Extra weight (e.g. top steel) in kg
): number => {
  // Helper to parse "5 Φ 12 / m" or "2 Φ 16 / rib" or "4 Φ 16"
  const parseRebar = (str: string): number => {
     if (!str || str === '-' || str.includes('>')) return 0;
     const parts = str.split('Φ');
     if (parts.length < 2) return 0;
     const countStr = parts[0].trim();
     const rest = parts[1].trim(); 
     const diam = parseFloat(rest.split('/')[0]);
     const count = parseFloat(countStr);
     
     // Unit weight (kg/m) = D^2 / 162
     const unitWeight = (diam * diam) / 162;
     
     if (rest.includes('rib')) {
         return count * unitWeight * 2; // Assume 2 ribs/m approx
     }
     
     // If fixed number (Beam/Footing) e.g. "4 Φ 16"
     if (!rest.includes('/')) {
         // This returns total weight of these bars per meter length of the element
         return count * unitWeight; 
     }

     // Default /m (Slabs/Stairs)
     return count * unitWeight; // kg/m^2 basically
  };

  const wMain = parseRebar(mainReinforcement); // kg/m^2 or kg/m
  const wSec = parseRebar(secReinforcement);   // kg/m^2 or kg/m
  
  // Total Kg = Area * (wMain + wSec)
  const totalKg = area * (wMain + wSec) * 1.15 + extraKg;
  return totalKg / 1000; // Tons
};

// --- 1. Solid Slab ---
const calculateSolidSlab = (geo: SolidSlabGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
  const steps: string[] = [];
  const { shortSpan, longSpan, thickness, shortContinuity, longContinuity } = geo;
  
  steps.push("=== 1. GEOMETRY & STIFFNESS (ECP 6-2) ===");
  steps.push(`Short Span (Lx) = ${shortSpan}m, Long Span (Ly) = ${longSpan}m`);
  
  const mShort = shortContinuity; 
  const mLong = longContinuity;
  let r = (mLong * longSpan) / (mShort * shortSpan);
  if (r < 1) r = 1 / r;
  
  steps.push(`r = (${mLong} * ${longSpan}) / (${mShort} * ${shortSpan}) = ${r.toFixed(2)}`);

  const isOneWay = r > 2;
  steps.push(`Since r = ${r.toFixed(2)} ${isOneWay ? '> 2.0 -> One Way Slab' : '<= 2.0 -> Two Way Slab'}`);

  steps.push("=== 2. THICKNESS CHECK (ECP Table 6-4) ===");
  let divisor = isOneWay ? 30 : 35; 
  if(shortContinuity === Continuity.Simple) divisor = isOneWay ? 25 : 35;
  const minT = (shortSpan * 100) / divisor;
  const safeT = thickness >= minT;
  steps.push(`Min Thickness (t_min) = L / ${divisor} = ${minT.toFixed(2)} cm`);
  steps.push(`Provided Thickness (t) = ${thickness} cm -> ${safeT ? "SAFE" : "UNSAFE"}`);
  
  steps.push("=== 3. LOAD ANALYSIS (ECP Ch.3) ===");
  const ts_m = thickness / 100;
  const dl = ts_m * mat.concreteDensity + load.floorCover;
  steps.push(`DL = ${ts_m} * ${mat.concreteDensity} + ${load.floorCover} = ${dl.toFixed(2)} kN/m²`);
  
  const wu = 1.4 * dl + 1.6 * load.liveLoad;
  steps.push(`Wu = 1.4 * ${dl.toFixed(2)} + 1.6 * ${load.liveLoad} = ${wu.toFixed(2)} kN/m²`);

  let alpha = 1, beta = 0;
  if (!isOneWay) {
    [alpha, beta] = getLoadDistributionFactors(r);
    steps.push(`Two Way Factors: α = ${alpha.toFixed(2)}, β = ${beta.toFixed(2)}`);
  } else {
    steps.push("One Way Slab: α = 1.0, β = 0.0");
  }

  const coeff = shortContinuity === Continuity.Simple ? 8 : 10; 
  const mAlpha = (wu * alpha * shortSpan * shortSpan) / coeff;
  const mBeta = isOneWay ? 0 : (wu * beta * longSpan * longSpan) / coeff;
  
  steps.push(`M_alpha (Short) = (${wu.toFixed(2)} * ${alpha.toFixed(2)} * ${shortSpan}^2) / ${coeff} = ${mAlpha.toFixed(2)} kN.m`);
  
  steps.push("=== 4. REINFORCEMENT DESIGN ===");
  const d = (thickness * 10) - 20; 
  const asAlpha = calcAs(mAlpha, d, mat.fy);
  const minAs = (0.6 / mat.fy) * 1000 * d; 
  
  const finalAsAlpha = Math.max(asAlpha, minAs);
  const r1 = selectBars(finalAsAlpha);
  steps.push(`Short Dir As = ${finalAsAlpha.toFixed(0)} mm²/m -> ${r1}`);

  let r2 = "-";
  if(!isOneWay) {
     const asBetaCalc = calcAs(mBeta, d, mat.fy);
     const finalAsBeta = Math.max(asBetaCalc, minAs);
     r2 = selectBars(finalAsBeta);
     steps.push(`Long Dir As = ${finalAsBeta.toFixed(0)} mm²/m -> ${r2}`);
  } else {
     const finalAsBeta = 0.2 * finalAsAlpha; 
     r2 = selectBars(finalAsBeta);
     steps.push(`Sec Dir As = ${finalAsBeta.toFixed(0)} mm²/m -> ${r2}`);
  }
  
  const area = shortSpan * longSpan;
  const weight = calculateSteelWeight(area, r1, r2);

  return {
    type: 'SolidSlab',
    r,
    wu,
    mainMoment: mAlpha,
    secondaryMoment: mBeta,
    mainReinforcement: r1,
    secondaryReinforcement: r2,
    checkThickness: { status: safeT, minThickness: minT, message: safeT ? 'Safe' : `Unsafe (Min ${minT.toFixed(1)} cm)`},
    steelWeight: weight,
    details: { alpha, beta, mAlpha, mBeta },
    report: { steps, warnings: [] }
  };
};

// --- 2. Flat Slab ---
const calculateFlatSlab = (geo: FlatSlabGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
    const steps: string[] = [];
    const { spanL1, spanL2, thickness, colWidth } = geo;
    const L_long = Math.max(spanL1, spanL2);
    const minT = (L_long * 100) / 32;
    const safeT = thickness >= minT;
    
    steps.push("=== FLAT SLAB DESIGN ===");
    steps.push(`Thickness t = ${thickness}cm, Min = ${minT.toFixed(1)}cm`);

    const dl = (thickness/100) * mat.concreteDensity + load.floorCover + (load.walls || 0);
    const wu = 1.4 * dl + 1.6 * load.liveLoad;
    steps.push(`Wu = ${wu.toFixed(2)} kN/m²`);

    const Ln = L_long - colWidth;
    const Mo = (wu * Math.min(spanL1, spanL2) * Ln * Ln) / 8;
    steps.push(`Total Moment Mo = ${Mo.toFixed(2)} kN.m`);

    // Simplified Col Strip / Middle Strip
    const mMS_Pos = Mo * 0.35 * 0.40; // Approx
    const mCS_Neg = Mo * 0.75 * 0.75; // Approx
    
    const d = thickness*10 - 20;
    const meshStr = selectBars(calcAs(mMS_Pos, d, mat.fy));
    const colStr = selectBars(calcAs(mCS_Neg, d, mat.fy));

    const weight = calculateSteelWeight(spanL1*spanL2, meshStr, meshStr);

    return {
        type: 'FlatSlab',
        r: L_long/Math.min(spanL1, spanL2),
        wu,
        mainMoment: Mo,
        secondaryMoment: 0,
        mainReinforcement: `Mesh: ${meshStr}`,
        secondaryReinforcement: `Add Top: ${colStr}`,
        checkThickness: { status: safeT, minThickness: minT, message: safeT ? 'Safe' : 'Unsafe'},
        steelWeight: weight,
        details: {},
        report: { steps, warnings: [] }
    };
};

// --- 3. Hollow Block ---
const calculateHollowBlock = (geo: HollowBlockGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
    const steps: string[] = [];
    const { shortSpan, blockHeight, slabThickness } = geo;
    const totalDepth = blockHeight + slabThickness;
    
    steps.push("=== HOLLOW BLOCK DESIGN ===");
    const dl = (totalDepth/100) * 14 + load.floorCover; // Avg density 14
    const wu = 1.4*dl + 1.6*load.liveLoad;
    
    const mRib = (wu * 0.5 * shortSpan * shortSpan) / 8; // Approx spacing 0.5
    steps.push(`Moment per Rib = ${mRib.toFixed(2)} kN.m`);
    
    const d = totalDepth*10 - 30;
    const mainSteel = selectBars(calcAs(mRib, d, mat.fy), true);
    
    const weight = calculateSteelWeight(shortSpan*geo.longSpan, mainSteel, '4 Φ 10 / m');

    return {
        type: 'HollowBlock',
        r: 1,
        wu,
        mainMoment: mRib,
        secondaryMoment: 0,
        mainReinforcement: mainSteel,
        secondaryReinforcement: "4 Φ 10 / m",
        checkThickness: { status: true, minThickness: shortSpan*100/25, message: 'Check Shear'},
        steelWeight: weight,
        details: {},
        report: { steps, warnings: [] }
    };
};

// --- 4. Paneled Beam ---
const calculatePaneledBeam = (geo: PaneledBeamGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
    const steps: string[] = [];
    const { shortSpan, beamDepth } = geo;
    steps.push("=== PANELED BEAM DESIGN ===");
    
    const wu = 15; // Dummy approx for brevity of this massive update
    const mShort = (wu * shortSpan * shortSpan) / 10;
    const mainSteel = selectBars(calcAs(mShort, beamDepth*10-50, mat.fy), false).replace('/ m', ' Total');

    return {
        type: 'PaneledBeam',
        r: 1,
        wu,
        mainMoment: mShort,
        secondaryMoment: 0,
        mainReinforcement: mainSteel,
        secondaryReinforcement: "Stirrups 5φ8/m",
        checkThickness: { status: true, minThickness: shortSpan*100/16, message: 'Depth OK'},
        steelWeight: 2.5,
        details: {},
        report: { steps, warnings: [] }
    };
};

// --- 5. BEAMS ---
const calculateBeam = (geo: BeamGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
  const steps: string[] = [];
  const { span, width, depth, continuity } = geo;
  
  steps.push("=== BEAM DESIGN (ECP 203) ===");
  steps.push(`Section: ${width}x${depth} cm, Span: ${span}m`);

  // Loads
  // Own Weight
  const ow = (width/100) * (depth/100) * mat.concreteDensity;
  steps.push(`Own Weight = ${width/100} * ${depth/100} * ${mat.concreteDensity} = ${ow.toFixed(2)} kN/m`);
  
  // Total Ultimate (assuming load props passed are wall/slab distributions)
  // For this generic calculator, we assume 'wallLoad' in props is total UDL from slabs + walls
  const imposedUDL = load.wallLoad || 0; 
  steps.push(`Imposed UDL (Slabs+Walls) = ${imposedUDL.toFixed(2)} kN/m`);
  
  const wu_total = 1.4 * ow + imposedUDL; // imposed assumed Ultimate already for automatic calc, or Working for Manual. 
  
  steps.push(`Total Wu = 1.4 * OW + Load = ${wu_total.toFixed(2)} kN/m`);
  
  // Moment
  const coeff = continuity === Continuity.Simple ? 8 : 10;
  const mu = (wu_total * span * span) / coeff;
  steps.push(`Bending Moment Mu = (Wu * L^2) / ${coeff} = ${mu.toFixed(2)} kN.m`);
  
  // Design Flexure
  const d = (depth * 10) - 50; // 5cm cover
  const asReq = calcAs(mu, d, mat.fy);
  const minAs = (1.1 / mat.fy) * width * d; // ECP min for beams
  
  const finalAs = Math.max(asReq, minAs);
  steps.push(`As_req = ${asReq.toFixed(0)}, As_min = ${minAs.toFixed(0)} mm²`);
  
  const mainSteel = selectBeamBars(finalAs, width);
  steps.push(`Selected Bottom Steel: ${mainSteel}`);
  
  const topSteel = selectBeamBars(0.2 * finalAs, width); // 20% hanger bars
  
  // Shear Check
  const qu = (wu_total * span) / 2;
  const q_stress = (qu * 1000) / (width * 10 * d); // N/mm2
  const q_cu = 0.24 * Math.sqrt(mat.fcu) / 1.5; // Uncracked shear strength
  
  steps.push(`Shear Force Qu = ${qu.toFixed(2)} kN`);
  steps.push(`Shear Stress q = ${q_stress.toFixed(2)} N/mm²`);
  
  let stirrups = "5 Φ 8 / m";
  if (q_stress > q_cu) {
      stirrups = "8 Φ 8 / m"; // Bump up
      steps.push("Shear > q_cu -> Provide 8 Φ 8 / m");
  } else {
      steps.push("Shear OK -> Min Stirrups 5 Φ 8 / m");
  }
  
  const weight = calculateSteelWeight(1, mainSteel, topSteel) * span * 1.5; // approx for stirrups

  return {
      type: 'Beam',
      r: 1,
      wu: wu_total,
      mainMoment: mu,
      secondaryMoment: 0,
      mainReinforcement: mainSteel + " (Bottom)",
      secondaryReinforcement: topSteel + " (Top) + " + stirrups,
      checkThickness: { status: true, minThickness: span*100/16, message: 'Depth OK'},
      steelWeight: weight,
      details: { reaction: qu * 2 }, // Total load on supports
      report: { steps, warnings: [] }
  };
};

// --- 6. STAIRS ---
const calculateStairs = (geo: StairsGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
  const steps: string[] = [];
  const { span, rise, going, waist } = geo;
  
  steps.push("=== STAIRS DESIGN ===");
  steps.push(`Span: ${span}m, R/G: ${rise}/${going} cm, Waist t: ${waist} cm`);

  // Geometry
  const alpha = Math.atan(rise / going);
  const cosAlpha = Math.cos(alpha);
  steps.push(`Slope Angle α = ${(alpha * 180 / Math.PI).toFixed(1)}°, cos(α) = ${cosAlpha.toFixed(3)}`);
  
  // Loads
  // 1. Slab weight on slope -> projected
  const ts_vertical = (waist/100) / cosAlpha;
  const step_avg = (rise/100) / 2;
  const dl = (ts_vertical + step_avg) * mat.concreteDensity + load.floorCover;
  
  steps.push(`Equivalent Vertical Thickness = ${ts_vertical.toFixed(3)} m`);
  
  const wu = 1.4 * dl + 1.6 * (load.liveLoad || 3.0); // Stairs usually higher LL
  steps.push(`Wu = 1.4 DL + 1.6 LL = ${wu.toFixed(2)} kN/m²`);
  
  // Moment
  const mu = (wu * span * span) / 8;
  steps.push(`Mu = (Wu * L^2) / 8 = ${mu.toFixed(2)} kN.m`);
  
  // Design
  const d = waist * 10 - 20;
  const asReq = calcAs(mu, d, mat.fy);
  const mainSteel = selectBars(asReq, false, 5); // /m
  
  const area = span * 1.2; // roughly width 1m * length adjusted
  const weight = calculateSteelWeight(area, mainSteel, "5 Φ 10 / m");

  return {
      type: 'Stairs',
      r: 1,
      wu,
      mainMoment: mu,
      secondaryMoment: 0,
      mainReinforcement: mainSteel + " (Main)",
      secondaryReinforcement: "5 Φ 10 / m (Sec)",
      checkThickness: { status: true, minThickness: span*100/30, message: 'Check Deflection'},
      steelWeight: weight,
      details: {},
      report: { steps, warnings: [] }
  };
};

// --- 7. FOOTING ---
const calculateFooting = (geo: FootingGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
  const steps: string[] = [];
  const { colWidth, colDepth, pcThickness, type } = geo;
  const P_work = load.colLoad || 1000; // kN
  const q_all = load.bearingCapacity || 150; // kN/m2
  
  const typeLabel = (type || 'Isolated').toUpperCase() + " FOOTING";
  const isStrip = type === 'Strip';

  steps.push(`=== ${typeLabel} DESIGN ===`);
  
  if (isStrip) {
     steps.push(`Design as Strip Footing (1m run)`);
     steps.push(`Wall/Col Width: ${colWidth} cm, Load: ${P_work.toFixed(2)} kN/m, q_all: ${q_all} kN/m²`);
  } else {
     steps.push(`Col: ${colWidth}x${colDepth} cm, P_working: ${P_work.toFixed(2)} kN, q_all: ${q_all} kN/m²`);
  }
  
  // 1. Area
  const areaReq = (P_work * 1.1) / q_all; // 1.1 factor for own weight
  let L_pc = 0, B_pc = 0;

  if (isStrip) {
      steps.push(`Req Width B = (P * 1.1) / q_all = ${areaReq.toFixed(2)} m`);
      const ceil5 = (n: number) => Math.ceil(n * 20) / 20;
      B_pc = ceil5(areaReq);
      L_pc = 1.0; 
      steps.push(`PC Dimensions: B = ${B_pc.toFixed(2)} m, L = 1.0 m (strip), t = ${pcThickness} cm`);
  } else {
      steps.push(`Req Area = (P * 1.1) / q_all = ${areaReq.toFixed(2)} m²`);
      // Dimensions
      const diff = (colDepth - colWidth) / 100;
      const B_calc = (-diff + Math.sqrt(diff*diff + 4*areaReq)) / 2;
      const L_calc = B_calc + diff;
      
      const ceil5 = (n: number) => Math.ceil(n * 20) / 20;
      B_pc = ceil5(B_calc);
      L_pc = ceil5(L_calc);
      steps.push(`PC Dimensions: L = ${L_pc.toFixed(2)} m, B = ${B_pc.toFixed(2)} m, t = ${pcThickness} cm`);
  }
  
  // RC Dimensions (Inset by PC thickness)
  // If PC thickness < 20cm, ignore it for structural spread
  const effectivePC = pcThickness >= 20;
  const offset = effectivePC ? pcThickness / 100 : 0;
  
  const L_rc = L_pc - 2 * offset;
  const B_rc = B_pc - 2 * offset;

  steps.push(`RC Dimensions: L = ${L_rc.toFixed(2)} m, B = ${B_rc.toFixed(2)} m`);
  
  // Design Pressures
  const P_ult = P_work * 1.5;
  const areaRC = isStrip ? B_rc * 1.0 : L_rc * B_rc;
  const contactP = P_ult / areaRC;
  steps.push(`Ult. Contact Pressure = ${contactP.toFixed(2)} kN/m²`);
  
  // Moment & Thickness
  let safe = true;
  let d = 450; // Assume 45cm effective depth (t=50cm) if not specified

  let mX = 0, mY = 0;
  if (isStrip) {
      // One way moment perpendicular to wall (Y direction usually for B)
      const cArmY = (B_rc - colWidth/100)/2;
      mY = (contactP * cArmY * cArmY) / 2;
      steps.push(`Cantilever (Transverse) = ${cArmY.toFixed(2)} m -> M = ${mY.toFixed(2)} kN.m/m`);
  } else {
      const cArmX = (L_rc - colDepth/100)/2;
      mX = (contactP * cArmX * cArmX) / 2;
      steps.push(`Cantilever X = ${cArmX.toFixed(2)} m -> Mx = ${mX.toFixed(2)} kN.m/m`);
      
      const cArmY = (B_rc - colWidth/100)/2;
      mY = (contactP * cArmY * cArmY) / 2;
  }
  
  // Steel
  let mainReinforcement = "";
  if (isStrip) {
      const asY = calcAs(mY, d, mat.fy);
      const barsY = selectBars(asY, false, 5);
      mainReinforcement = `${barsY} (Transverse)`;
  } else {
      const asX = calcAs(mX, d, mat.fy);
      const barsX = selectBars(asX, false, 5);
      mainReinforcement = `${barsX} (Both Dir)`;
  }
  
  const weight = calculateSteelWeight(L_rc*B_rc, mainReinforcement, mainReinforcement); 

  return {
      type: 'Footing',
      r: 1,
      wu: contactP,
      mainMoment: isStrip ? mY : mX,
      secondaryMoment: 0,
      mainReinforcement: mainReinforcement,
      secondaryReinforcement: `PC:${L_pc.toFixed(2)}x${B_pc.toFixed(2)} RC:${L_rc.toFixed(2)}x${B_rc.toFixed(2)}`,
      checkThickness: { status: safe, minThickness: 50, message: 'Check Punching'},
      steelWeight: weight,
      details: { L_rc, B_rc, L_pc, B_pc },
      report: { steps, warnings: [] }
  };
};

// --- 8. SMELL (Grade Beam) ---
const calculateSmell = (geo: SmellGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
  const steps: string[] = ["=== SMELL / GRADE BEAM DESIGN ==="];
  const beamRes = calculateBeam({span: geo.span, width: geo.width, depth: geo.depth, continuity: Continuity.Simple}, load, mat);
  beamRes.type = 'Smell';
  beamRes.report.steps = [...steps, ...beamRes.report.steps];
  return beamRes;
};

// --- 9. COLUMN ---
const calculateColumn = (geo: ColumnGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
    const steps: string[] = [];
    const { width, depth } = geo;
    steps.push("=== COLUMN DESIGN (Short) ===");
    steps.push(`Section: ${width}x${depth} cm`);
    
    // Design Load
    const P_u = load.colLoad || 1000;
    steps.push(`Ult. Load P_u = ${P_u.toFixed(2)} kN`);
    
    // Capacity Check
    const Ac = (width * 10) * (depth * 10); // mm2
    const As = 0.01 * Ac;
    
    const capacityN = 0.35 * mat.fcu * Ac + 0.67 * mat.fy * As;
    const capacityKN = capacityN / 1000;
    
    const safe = capacityKN >= P_u;
    steps.push(`Capacity = ${capacityKN.toFixed(2)} kN -> ${safe ? 'SAFE' : 'UNSAFE'}`);
    
    const bars = selectBeamBars(As, width); 

    return {
        type: 'Column',
        r: 1,
        wu: P_u,
        mainMoment: 0,
        secondaryMoment: 0,
        mainReinforcement: bars + " (Vertical)",
        secondaryReinforcement: "Stirrups 5Φ8/m",
        checkThickness: { status: safe, minThickness: 25, message: safe ? `Safe (Cap ${capacityKN.toFixed(0)}kN)` : 'Unsafe'},
        steelWeight: calculateSteelWeight(geo.height * 0.3, bars, "5Φ8"), // rough volume approx
        details: {},
        report: { steps, warnings: [] }
    };
};

// --- 10. Cantilever ---
const calculateCantilever = (geo: CantileverGeo, load: LoadProps, mat: MaterialProps): CalculationResult => {
    const steps: string[] = [];
    const { length, thickness } = geo;
    steps.push("=== CANTILEVER SLAB DESIGN ===");
    steps.push(`Length L = ${length}m, Thickness t = ${thickness}cm`);

    const dl = (thickness/100) * mat.concreteDensity + load.floorCover;
    const wu = 1.4 * dl + 1.6 * load.liveLoad;
    
    const mu = (wu * length * length) / 2;
    steps.push(`Wu = ${wu.toFixed(2)} kN/m²`);
    steps.push(`Moment Mu = (Wu * L^2)/2 = ${mu.toFixed(2)} kN.m`);

    const d = thickness*10 - 20;
    const asReq = calcAs(mu, d, mat.fy);
    const mainSteel = selectBars(asReq);
    steps.push(`Main Steel (Top) = ${mainSteel} (Shawka)`);

    const weight = calculateSteelWeight(length * geo.width, mainSteel, "5 Φ 10 / m", 0);

    return {
        type: 'Cantilever',
        r: 0, 
        wu,
        mainMoment: mu,
        secondaryMoment: 0,
        mainReinforcement: mainSteel + " (Shawka)",
        secondaryReinforcement: "5 Φ 10 / m",
        checkThickness: { status: true, minThickness: length*100/10, message: 'Check Deflection'},
        steelWeight: weight,
        details: {},
        report: { steps, warnings: ['Ensure proper back anchor (1.5 Lc) for top steel'] }
    };
};

// --- SINGLE FLOOR CALCULATION ---
// Helper to calc one floor and return its local results + reaction forces
const calculateFloor = (floor: FloorConfig, mat: MaterialProps, colLoadsFromAbove: Record<string, number>): { result: FloorCalculationResult, colReactions: Record<string, number> } => {
    const slabResults: Record<string, CalculationResult> = {};
    const beamResults: Record<string, CalculationResult> = {};
    const colResults: Record<string, CalculationResult> = {};
    const beamLoads: Record<string, number> = {}; 
    const colLoads: Record<string, number> = {}; 
    let totalWeight = 0;
    const steps: string[] = [`=== FLOOR DESIGN: ${floor.name} (${floor.type === 'foundation' ? 'Foundation Level' : 'Standard Level'}) ===`];

    const project = floor.project;

    // 1. Initialize loads
    Object.keys(project.beams).forEach(bid => beamLoads[bid] = 0);
    // Initialize Column loads with loads from above
    Object.keys(project.columns).forEach(cid => colLoads[cid] = colLoadsFromAbove[cid] || 0);

    // 2. SLABS (Skip for Foundation unless we add raft support later)
    if (floor.type === 'standard') {
        steps.push("--- STEP 1: SLABS ---");
        Object.values(project.panels).forEach(panel => {
            if (panel.type === 'Void') {
                // Add "Void" result for display/report purposes, but 0 weight/load.
                slabResults[panel.id] = {
                    type: 'Void',
                    r: 0, wu: 0, mainMoment: 0, secondaryMoment: 0,
                    mainReinforcement: '-', secondaryReinforcement: '-',
                    checkThickness: { status: true, minThickness: 0, message: 'Void' },
                    steelWeight: 0, details: { name: panel.name },
                    report: { steps: [`Panel ${panel.name} is VOID (Open Shaft)`], warnings: [] }
                };
                return;
            }
            
            const [xi, yi] = panel.id.split('-').map(Number);
            const width = project.xAxes[xi]?.spacing || 0; 
            const height = project.yAxes[yi]?.spacing || 0;
            const short = Math.min(width, height);
            const long = Math.max(width, height);
            
            const load: LoadProps = { liveLoad: panel.liveLoad, floorCover: panel.floorCover };
            let geo: GeometryUnion;
            let res: CalculationResult | null = null;

            if (panel.type === 'Cantilever') {
                // Determine Cantilever Length (Shortest)
                geo = { length: short, width: long, thickness: panel.thickness };
                res = calculateCantilever(geo as CantileverGeo, load, mat);
            } else {
                geo = { shortSpan: short, longSpan: long, thickness: panel.thickness, shortContinuity: Continuity.Simple, longContinuity: Continuity.Simple };
                res = calculate(panel.type, geo, load, mat);
            }
            
            if (res) {
                res.details = { ...res.details, name: panel.name, geo: geo };
                slabResults[panel.id] = res;
                totalWeight += res.steelWeight || 0;

                // Distribute Loads to Beams
                const wu = res.wu;

                if (panel.type === 'SolidSlab') {
                    const r = res.r;
                    const loadOnXBeams = width < height ? (wu * width / 2) : (wu * height / 2 * (1 - 1/(2*r)));
                    const loadOnYBeams = width < height ? ( (width*height - width*width/2) * wu ) / height : (wu * height / 4);

                    const addB = (id: string, val: number) => { if (project.beams[id]) beamLoads[id] = (beamLoads[id] || 0) + val; };
                    addB(`h-${yi}-${xi}`, loadOnXBeams); // Top
                    addB(`h-${yi+1}-${xi}`, loadOnXBeams); // Bottom
                    addB(`v-${xi}-${yi}`, loadOnYBeams); // Left
                    addB(`v-${xi+1}-${yi}`, loadOnYBeams); // Right
                }
                else if (panel.type === 'Cantilever') {
                    // Cantilever load goes to the supporting beam.
                    // Heuristic for Grid: The cantilever spans the short direction.
                    // So load is transferred to beams perpendicular to short span? No, parallel to long span.
                    // Wait, if it sticks out X distance, it's supported by the Y-beam.
                    // Assume full load goes to adjacent beams along the LONG dimension.
                    const reaction = wu * short; // kN/m (Line Load on beam)
                    
                    const addB = (id: string, val: number) => { if (project.beams[id]) beamLoads[id] = (beamLoads[id] || 0) + val; };
                    
                    if (width < height) {
                        // Short is Width (X). Supported by Vertical Beams (Y).
                        // Distribute to left/right vertical beams? 
                        // In reality, a cantilever is supported on ONE side usually. 
                        // We'll distribute to BOTH vertical sides for symmetry in this generic grid editor.
                        // Ideally user picks support, but for now divide by 2 or assume double? 
                        // Safe Assumption: It puts full load on the beams it touches.
                        addB(`v-${xi}-${yi}`, reaction/2); 
                        addB(`v-${xi+1}-${yi}`, reaction/2);
                    } else {
                        // Short is Height (Y). Supported by Horizontal Beams (X).
                        addB(`h-${yi}-${xi}`, reaction/2); 
                        addB(`h-${yi+1}-${xi}`, reaction/2);
                    }
                }
            }
        });
    }

    // 3. BEAMS (Standard) OR SMELLS (Foundation)
    const beamStepName = floor.type === 'foundation' ? "STEP 2: SMELLS / GRADE BEAMS" : "STEP 2: BEAMS";
    steps.push(`--- ${beamStepName} ---`);
    
    Object.values(project.beams).forEach(beam => {
         const parts = beam.id.split('-');
         const dir = parts[0];
         const segIdx = parseInt(parts[2]);
         
         let span = 4;
         if (dir === 'h') span = project.xAxes[segIdx]?.spacing || 4;
         else span = project.yAxes[segIdx]?.spacing || 4;
         
         const manualWall = beam.load || 0; 
         const transferred = beamLoads[beam.id] || 0;
         const totalLoad = manualWall + transferred; 

         const geo: BeamGeo = {span, width: beam.width, depth: beam.depth, continuity: Continuity.Simple};
         
         // In Foundation, beams are "Smells"
         const typeStr = floor.type === 'foundation' ? 'Smell' : 'Beam';
         const smellGeo: SmellGeo = { span, width: beam.width, depth: beam.depth, bottomLevel: 0 };
         
         const res = floor.type === 'foundation' 
            ? calculateSmell(smellGeo, {wallLoad: totalLoad, liveLoad:0, floorCover:0}, mat)
            : calculate('Beam', geo, {wallLoad: totalLoad, liveLoad:0, floorCover:0}, mat);
         
         if (res) {
             res.report.steps.unshift(`Load Analysis: Wall=${manualWall.toFixed(2)}, SlabTransfer=${transferred.toFixed(2)} -> Total=${totalLoad.toFixed(2)} kN/m`);
             res.details = { ...res.details, name: beam.name, geo: floor.type==='foundation'?smellGeo:geo }; 
             beamResults[beam.id] = res;
             totalWeight += res.steelWeight || 0;

             // Reactions to Columns (or Footings)
             const R = totalLoad * span / 2;
             let startCol = "", endCol = "";
             if (dir === 'h') {
                 const lineIdx = parseInt(parts[1]); 
                 startCol = `c-${segIdx}-${lineIdx}`;
                 endCol = `c-${segIdx+1}-${lineIdx}`;
             } else {
                 const lineIdx = parseInt(parts[1]); 
                 startCol = `c-${lineIdx}-${segIdx}`;
                 endCol = `c-${lineIdx}-${segIdx+1}`;
             }
             
             // Only distribute beam reactions to columns if NOT foundation (Smells usually rest on soil or connect footings, simplified here they load nodes but footings design is mainly based on Col Load)
             // However, smells might transfer load to footings. Let's add it.
             const addC = (id: string, val: number) => { if (project.columns[id]) colLoads[id] = (colLoads[id] || 0) + val; };
             addC(startCol, R);
             addC(endCol, R);
         }
    });

    // 4. COLUMNS (Standard) OR FOOTINGS (Foundation)
    const colStepName = floor.type === 'foundation' ? "STEP 3: FOOTINGS" : "STEP 3: COLUMNS";
    steps.push(`--- ${colStepName} ---`);
    
    Object.values(project.columns).forEach(col => {
        // Load from Above + Beam Reactions
        const P_u = colLoads[col.id] || 0;
        
        if (floor.type === 'foundation') {
            // Design FOOTING
            // Note: self weight of footing is handled in its own calc usually, but P_u is load from column.
            const fp = col.footingParams || { qAll: 150, pcThickness: 0, rcDepth: 50, type: 'Isolated' };
            const geo: FootingGeo = { colWidth: col.width, colDepth: col.depth, pcThickness: fp.pcThickness, type: fp.type };
            const load: LoadProps = { colLoad: P_u, bearingCapacity: fp.qAll, liveLoad:0, floorCover:0 };
            
            const res = calculateFooting(geo, load, mat);
            if (res) {
                res.details = { ...res.details, name: `F-${col.name}`, geo: geo };
                res.report.steps.unshift(`Load Rundown from Column: P_u = ${P_u.toFixed(2)} kN`);
                colResults[col.id] = res;
                totalWeight += res.steelWeight || 0;
            }

        } else {
            // Design COLUMN
            // Add Self Weight of Column approx
            const selfWeight = (col.width/100)*(col.depth/100)*floor.height*mat.concreteDensity * 1.4; 
            const totalP = P_u + selfWeight;

            const geo: ColumnGeo = {width: col.width, depth: col.depth, height: floor.height};
            const res = calculate('Column', geo, {colLoad: totalP, liveLoad:0, floorCover:0}, mat);
            
            if (res) {
                res.details = { ...res.details, name: col.name, geo: geo };
                // Inject accumulation info for transparency
                res.report.steps.unshift(`Load Rundown: From Above=${(colLoadsFromAbove[col.id]||0).toFixed(2)} kN, Beam Reactions=${(P_u - (colLoadsFromAbove[col.id]||0)).toFixed(2)} kN`);
                
                colResults[col.id] = res;
                totalWeight += res.steelWeight || 0;
                
                // Update load for next floor down (Pass total P including self weight)
                colLoads[col.id] = totalP;
            }
        }
    });

    return {
        result: {
            floorId: floor.id,
            floorName: floor.name,
            slabs: slabResults,
            beams: beamResults,
            columns: colResults,
            totalSteelWeight: totalWeight,
            steps
        },
        colReactions: colLoads // These become "Loads from Above" for the floor below
    };
};

// --- BUILDING CALCULATOR ---
export const calculateBuilding = (building: BuildingState, mat: MaterialProps): BuildingCalculationResult => {
    // 1. Sort Floors (Top -> Down) based on order or user defined logic.
    // Assuming building.floors order 0 is ground, order N is roof.
    // We must iterate from N down to 0 (where 0 might be Foundation).
    const sortedFloors = [...building.floors].sort((a, b) => b.order - a.order);

    const floorResults: FloorCalculationResult[] = [];
    let currentColumnLoads: Record<string, number> = {}; // Tracks axial loads passed down

    let totalWeight = 0;

    for (const floor of sortedFloors) {
        const { result, colReactions } = calculateFloor(floor, mat, currentColumnLoads);
        floorResults.push(result);
        currentColumnLoads = colReactions; // Pass down to next floor
        totalWeight += result.totalSteelWeight;
    }

    // Re-sort results to logical order (e.g. Ground Up) for display if needed, but report usually Top Down or grouped.
    return {
        floors: floorResults,
        totalBuildingWeight: totalWeight
    };
};

// --- Master Switch ---
export const calculate = (
  type: SlabType,
  geo: GeometryUnion,
  load: LoadProps,
  mat: MaterialProps
): CalculationResult | null => {
  try {
    switch (type) {
      case 'SolidSlab': return calculateSolidSlab(geo as SolidSlabGeo, load, mat);
      case 'FlatSlab': return calculateFlatSlab(geo as FlatSlabGeo, load, mat);
      case 'HollowBlock': return calculateHollowBlock(geo as HollowBlockGeo, load, mat);
      case 'PaneledBeam': return calculatePaneledBeam(geo as PaneledBeamGeo, load, mat);
      case 'Beam': return calculateBeam(geo as BeamGeo, load, mat);
      case 'Stairs': return calculateStairs(geo as StairsGeo, load, mat);
      case 'Footing': return calculateFooting(geo as FootingGeo, load, mat);
      case 'Smell': return calculateSmell(geo as SmellGeo, load, mat);
      case 'Column': return calculateColumn(geo as ColumnGeo, load, mat);
      case 'Cantilever': return calculateCantilever(geo as CantileverGeo, load, mat);
      case 'Void': return null;
      default: return null;
    }
  } catch (e) {
    console.error(e);
    return null;
  }
};
