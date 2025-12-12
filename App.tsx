
import React, { useState, useEffect } from 'react';
import { Continuity, LoadProps, MaterialProps, CalculationResult, SlabType, SolidSlabGeo, FlatSlabGeo, HollowBlockGeo, PaneledBeamGeo, BeamGeo, StairsGeo, FootingGeo, SmellGeo, ColumnGeo } from './types';
import { calculate } from './services/calculationService';
import SlabDrawing from './components/SlabDrawing';
import CalculationReport from './components/CalculationReport';
import FullPlanEditor from './components/FullPlanEditor';
import { Calculator, ChevronRight, PenTool, Layout, ArrowDownCircle, FileText, Grid, Box, Square, Layers, AlignJustify, ArrowUpRight, Anchor, Minus, Map, Columns, HardHat, LayoutGrid } from 'lucide-react';

const App: React.FC = () => {
  // --- Splash Screen State ---
  const [showSplash, setShowSplash] = useState(true);

  // --- State ---
  const [slabType, setSlabType] = useState<SlabType | 'FullPlan'>('SolidSlab');

  // Input States (Union)
  const [solidGeo, setSolidGeo] = useState<SolidSlabGeo>({ shortSpan: 4, longSpan: 5, thickness: 14, shortContinuity: Continuity.Simple, longContinuity: Continuity.Simple });
  const [flatGeo, setFlatGeo] = useState<FlatSlabGeo>({ spanL1: 6, spanL2: 6, thickness: 20, colWidth: 0.5, hasDropPanel: false });
  const [hbGeo, setHbGeo] = useState<HollowBlockGeo>({ shortSpan: 5, longSpan: 6, blockHeight: 20, ribWidth: 10, slabThickness: 5, blockType: 'Cement', shortContinuity: Continuity.Simple });
  const [paneledGeo, setPaneledGeo] = useState<PaneledBeamGeo>({ shortSpan: 10, longSpan: 12, beamSpacing: 3, beamWidth: 25, beamDepth: 70, slabThickness: 10 });
  const [beamGeo, setBeamGeo] = useState<BeamGeo>({ span: 5, width: 25, depth: 60, continuity: Continuity.Simple });
  const [stairsGeo, setStairsGeo] = useState<StairsGeo>({ span: 4, rise: 15, going: 30, waist: 16 });
  const [footingGeo, setFootingGeo] = useState<FootingGeo>({ colWidth: 30, colDepth: 60, pcThickness: 0, type: 'Isolated' });
  const [smellGeo, setSmellGeo] = useState<SmellGeo>({ span: 4, width: 25, depth: 60, bottomLevel: 0 });
  const [columnGeo, setColumnGeo] = useState<ColumnGeo>({ width: 25, depth: 60, height: 3 });

  const [load, setLoad] = useState<LoadProps>({ liveLoad: 2.0, floorCover: 1.5, walls: 1.0, bearingCapacity: 150, colLoad: 1000, wallLoad: 15 });
  const [mat, setMat] = useState<MaterialProps>({ fcu: 25, fy: 360, concreteDensity: 25 });

  const [result, setResult] = useState<CalculationResult | null>(null);
  const [showReport, setShowReport] = useState(false);

  // --- Handlers ---
  const handleCalculate = () => {
    if (slabType === 'FullPlan') return; 

    let geo: any = solidGeo;
    if (slabType === 'FlatSlab') geo = flatGeo;
    if (slabType === 'HollowBlock') geo = hbGeo;
    if (slabType === 'PaneledBeam') geo = paneledGeo;
    if (slabType === 'Beam') geo = beamGeo;
    if (slabType === 'Stairs') geo = stairsGeo;
    if (slabType === 'Footing') geo = footingGeo;
    if (slabType === 'Smell') geo = smellGeo;
    if (slabType === 'Column') geo = columnGeo;

    const res = calculate(slabType as SlabType, geo, load, mat);
    setResult(res);
  };
  
  // Splash Screen Timer
  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 5000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (slabType !== 'FullPlan') handleCalculate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slabType, solidGeo, flatGeo, hbGeo, paneledGeo, beamGeo, stairsGeo, footingGeo, smellGeo, columnGeo, load, mat]);

  // Generic updater
  const updateGeo = (setter: any) => (field: string, val: any) => setter((p: any) => ({ ...p, [field]: val }));

  // --- Type Configs ---
  
  // 1. Defined Slab Systems (Grouped)
  const slabSubTypes = [
     { id: 'SolidSlab', label: 'Solid Slab', icon: Square },
     { id: 'FlatSlab', label: 'Flat Slab', icon: Layers },
     { id: 'HollowBlock', label: 'Hollow Block', icon: Box },
     { id: 'PaneledBeam', label: 'Paneled Beam', icon: Grid },
  ];

  const isSlabGroup = slabSubTypes.some(t => t.id === slabType);

  // 2. Main Navigation Items
  const navItems = [
     { id: 'FullPlan', label: 'Full Plan Project', icon: Map },
     { id: 'Slabs', label: 'Slab Systems', icon: LayoutGrid, group: true },
     { id: 'Beam', label: 'Beam', icon: AlignJustify },
     { id: 'Column', label: 'Column', icon: Columns },
     { id: 'Stairs', label: 'Stairs', icon: ArrowUpRight },
     { id: 'Footing', label: 'Footing', icon: Anchor },
     { id: 'Smell', label: 'Smell', icon: Minus },
  ];

  // --- Render Splash Screen ---
  if (showSplash) {
    return (
      <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center text-white p-4 overflow-hidden bg-[conic-gradient(at_top,_var(--tw-gradient-stops))] from-slate-900 via-blue-950 to-slate-900" dir="rtl">
        
        {/* Background Effects */}
        <div className="absolute inset-0 pointer-events-none">
            <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-600/20 rounded-full blur-[100px] animate-pulse"></div>
            <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-600/10 rounded-full blur-[100px] animate-pulse delay-700"></div>
        </div>

        <div className="relative z-10 flex flex-col items-center">
            {/* Logo Circle */}
            <div className="mb-10 p-8 rounded-full bg-gradient-to-br from-slate-800 to-black shadow-[0_0_50px_rgba(37,99,235,0.3)] border border-slate-700 flex items-center justify-center relative">
               <div className="absolute inset-0 rounded-full border border-blue-500/30 animate-[spin_10s_linear_infinite]"></div>
               <HardHat size={90} className="text-yellow-400 drop-shadow-[0_0_15px_rgba(250,204,21,0.6)]" />
            </div>
            
            {/* Title - Fixed Clipping with leading-normal and pb-4 */}
            <h1 className="text-7xl font-black mb-4 text-transparent bg-clip-text bg-gradient-to-r from-blue-300 via-white to-blue-300 tracking-tight drop-shadow-2xl text-center leading-normal pb-4">
              المهندس الذكي
            </h1>
            
            {/* Slogan */}
            <p className="text-2xl text-blue-100/90 font-light mb-12 text-center max-w-xl leading-relaxed tracking-wide">
              الطريق الأسرع للمهندس للتطور والإبداع
            </p>

            {/* Progress Bar */}
            <style>{`
                @keyframes growWidth {
                    0% { width: 0%; }
                    100% { width: 100%; }
                }
             `}</style>
             <div className="w-64 h-1.5 bg-slate-800 rounded-full overflow-hidden border border-slate-700/50 shadow-inner">
                <div className="h-full bg-gradient-to-r from-blue-500 to-cyan-400 shadow-[0_0_10px_rgba(59,130,246,0.5)]" style={{ animation: 'growWidth 5s linear forwards' }}></div>
             </div>
        </div>
        
        {/* Footer Credits */}
        <div className="absolute bottom-12 flex flex-col items-center gap-3 opacity-90">
           <span className="text-[10px] text-blue-300/70 tracking-[0.2em] uppercase font-semibold">Development & Design</span>
           <div className="px-6 py-2 bg-white/5 rounded-full backdrop-blur-md border border-white/10 shadow-lg">
               <span className="text-lg font-bold text-yellow-400 tracking-wide">Eng. Ahmed Hazem Ezzat</span>
           </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col print:bg-white">
      {/* Header */}
      <header className="bg-slate-900 text-white shadow-lg sticky top-0 z-50 print:hidden">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Layout className="w-8 h-8 text-blue-400" />
            <div>
              <h1 className="text-2xl font-bold font-sans">المهندس الذكي</h1>
              <p className="text-xs text-slate-300">تصميم المنشآت الخرسانية (ECP 203)</p>
            </div>
          </div>
          
          {/* Main Selector */}
          <div className="flex bg-slate-800 p-1 rounded-lg overflow-x-auto max-w-full">
             {navItems.map((item) => {
               const active = item.group ? isSlabGroup : slabType === item.id;
               return (
                 <button
                   key={item.id}
                   onClick={() => setSlabType((item.group ? 'SolidSlab' : item.id) as any)}
                   className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-colors whitespace-nowrap ${
                     active ? 'bg-blue-600 text-white shadow' : 'text-slate-300 hover:bg-slate-700'
                   }`}
                 >
                   <item.icon className="w-4 h-4" />
                   {item.label}
                 </button>
               )
             })}
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-8 flex-grow w-full print:block print:p-0">
        
        {/* Sub-Selector for Slab Systems */}
        {isSlabGroup && (
           <div className="mb-6 bg-white p-2 rounded-xl shadow-sm border border-gray-100 flex overflow-x-auto gap-2 print:hidden">
              {slabSubTypes.map(sub => (
                  <button 
                     key={sub.id}
                     onClick={() => setSlabType(sub.id as any)}
                     className={`flex-1 flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold transition-all ${
                        slabType === sub.id 
                          ? 'bg-blue-50 text-blue-700 border border-blue-200 shadow-sm' 
                          : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                     }`}
                  >
                     <sub.icon size={18} className={slabType === sub.id ? "text-blue-600" : "text-gray-400"}/>
                     {sub.label}
                  </button>
              ))}
           </div>
        )}

        {slabType === 'FullPlan' ? (
           <FullPlanEditor mat={mat} />
        ) : (
           <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Input Column */}
              <div className="lg:col-span-5 space-y-6 print:hidden">
                
                {/* Dynamic Inputs Section */}
                <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800 mb-4 pb-2 border-b">
                    <PenTool className="w-5 h-5 text-blue-600" />
                    {slabType} Data
                  </h2>

                  {/* Solid Slab Inputs */}
                  {slabType === 'SolidSlab' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Short Span (m)</label>
                            <input type="number" step="0.1" value={solidGeo.shortSpan} onChange={(e) => updateGeo(setSolidGeo)('shortSpan', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Continuity</label>
                            <select value={solidGeo.shortContinuity} onChange={(e) => updateGeo(setSolidGeo)('shortContinuity', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2">
                                <option value={Continuity.Simple}>Simple</option>
                                <option value={Continuity.OneSide}>One Side</option>
                                <option value={Continuity.TwoSides}>Two Sides</option>
                            </select>
                          </div>
                      </div>
                      <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Long Span (m)</label>
                            <input type="number" step="0.1" value={solidGeo.longSpan} onChange={(e) => updateGeo(setSolidGeo)('longSpan', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Continuity</label>
                            <select value={solidGeo.longContinuity} onChange={(e) => updateGeo(setSolidGeo)('longContinuity', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2">
                                <option value={Continuity.Simple}>Simple</option>
                                <option value={Continuity.OneSide}>One Side</option>
                                <option value={Continuity.TwoSides}>Two Sides</option>
                            </select>
                          </div>
                      </div>
                      <div>
                          <label className="block text-sm font-medium text-gray-700">Thickness (cm)</label>
                          <input type="number" value={solidGeo.thickness} onChange={(e) => updateGeo(setSolidGeo)('thickness', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                      </div>
                    </div>
                  )}
                  
                  {/* Beam Inputs */}
                  {(slabType === 'Beam' || slabType === 'Smell') && (
                      <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Span (m)</label>
                            <input type="number" value={slabType==='Beam' ? beamGeo.span : smellGeo.span} onChange={(e) => updateGeo(slabType==='Beam'?setBeamGeo:setSmellGeo)('span', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Width (cm)</label>
                                <input type="number" value={slabType==='Beam' ? beamGeo.width : smellGeo.width} onChange={(e) => updateGeo(slabType==='Beam'?setBeamGeo:setSmellGeo)('width', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Depth (cm)</label>
                                <input type="number" value={slabType==='Beam' ? beamGeo.depth : smellGeo.depth} onChange={(e) => updateGeo(slabType==='Beam'?setBeamGeo:setSmellGeo)('depth', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                            </div>
                          </div>
                          {slabType === 'Beam' && (
                              <div>
                              <label className="block text-sm font-medium text-gray-700">Continuity</label>
                              <select value={beamGeo.continuity} onChange={(e) => updateGeo(setBeamGeo)('continuity', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2">
                                <option value={Continuity.Simple}>Simple</option>
                                <option value={Continuity.OneSide}>One Side</option>
                                <option value={Continuity.TwoSides}>Two Sides</option>
                              </select>
                            </div>
                          )}
                      </div>
                  )}

                  {/* Column Inputs */}
                  {slabType === 'Column' && (
                      <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                              <div>
                                  <label className="block text-sm font-medium text-gray-700">Width (cm)</label>
                                  <input type="number" value={columnGeo.width} onChange={(e) => updateGeo(setColumnGeo)('width', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                              </div>
                              <div>
                                  <label className="block text-sm font-medium text-gray-700">Depth (cm)</label>
                                  <input type="number" value={columnGeo.depth} onChange={(e) => updateGeo(setColumnGeo)('depth', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                              </div>
                          </div>
                          <div>
                              <label className="block text-sm font-medium text-gray-700">Height (m)</label>
                              <input type="number" value={columnGeo.height} onChange={(e) => updateGeo(setColumnGeo)('height', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                          <div>
                              <label className="block text-sm font-medium text-gray-700">Axial Load (kN)</label>
                              <input type="number" value={load.colLoad} onChange={(e) => setLoad(p => ({...p, colLoad: parseFloat(e.target.value)}))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                      </div>
                  )}

                  {/* Stairs Inputs */}
                  {slabType === 'Stairs' && (
                      <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Horizontal Span (m)</label>
                            <input type="number" value={stairsGeo.span} onChange={(e) => updateGeo(setStairsGeo)('span', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Rise R (cm)</label>
                                <input type="number" value={stairsGeo.rise} onChange={(e) => updateGeo(setStairsGeo)('rise', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Going G (cm)</label>
                                <input type="number" value={stairsGeo.going} onChange={(e) => updateGeo(setStairsGeo)('going', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                            </div>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Waist Thickness (cm)</label>
                            <input type="number" value={stairsGeo.waist} onChange={(e) => updateGeo(setStairsGeo)('waist', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                      </div>
                  )}

                  {/* Footing Inputs */}
                  {slabType === 'Footing' && (
                      <div className="space-y-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Footing Type</label>
                            <select 
                                value={footingGeo.type || 'Isolated'} 
                                onChange={(e) => updateGeo(setFootingGeo)('type', e.target.value)} 
                                className="w-full bg-white border border-gray-300 rounded p-2"
                            >
                                <option value="Isolated">Isolated</option>
                                <option value="Combined">Combined</option>
                                <option value="Strip">Strip</option>
                                <option value="Strap">Strap</option>
                                <option value="Raft">Raft</option>
                            </select>
                          </div>
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Col Width (cm)</label>
                                <input type="number" value={footingGeo.colWidth} onChange={(e) => updateGeo(setFootingGeo)('colWidth', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Col Depth (cm)</label>
                                <input type="number" value={footingGeo.colDepth} onChange={(e) => updateGeo(setFootingGeo)('colDepth', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                            </div>
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700">PC Thickness (cm)</label>
                            <input type="number" value={footingGeo.pcThickness} onChange={(e) => updateGeo(setFootingGeo)('pcThickness', parseFloat(e.target.value))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                      </div>
                  )}
                  
                  {/* Flat/HB/Paneled inputs */}
                  {slabType === 'FlatSlab' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                             <label className="block text-sm font-medium text-gray-700">Span L1 (m)</label>
                             <input type="number" className="w-full bg-white border border-gray-300 p-2 rounded" placeholder="L1" value={flatGeo.spanL1} onChange={(e)=>updateGeo(setFlatGeo)('spanL1', parseFloat(e.target.value))} />
                          </div>
                          <div>
                             <label className="block text-sm font-medium text-gray-700">Span L2 (m)</label>
                             <input type="number" className="w-full bg-white border border-gray-300 p-2 rounded" placeholder="L2" value={flatGeo.spanL2} onChange={(e)=>updateGeo(setFlatGeo)('spanL2', parseFloat(e.target.value))} />
                          </div>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Thickness (cm)</label>
                            <input type="number" className="w-full bg-white border border-gray-300 p-2 rounded" placeholder="t" value={flatGeo.thickness} onChange={(e)=>updateGeo(setFlatGeo)('thickness', parseFloat(e.target.value))} />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700">Col Width (m)</label>
                            <input type="number" className="w-full bg-white border border-gray-300 p-2 rounded" placeholder="Col Width" value={flatGeo.colWidth} onChange={(e)=>updateGeo(setFlatGeo)('colWidth', parseFloat(e.target.value))} />
                        </div>
                      </div>
                  )}
                  {slabType === 'HollowBlock' && (
                      <div className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Short Span</label>
                            <input type="number" className="w-full bg-white border border-gray-300 p-2 rounded" placeholder="Short Span" value={hbGeo.shortSpan} onChange={(e)=>updateGeo(setHbGeo)('shortSpan', parseFloat(e.target.value))} />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700">Long Span</label>
                            <input type="number" className="w-full bg-white border border-gray-300 p-2 rounded" placeholder="Long Span" value={hbGeo.longSpan} onChange={(e)=>updateGeo(setHbGeo)('longSpan', parseFloat(e.target.value))} />
                          </div>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                            <div>
                                <label className="block text-xs text-gray-700">Block H</label>
                                <input type="number" className="w-full bg-white border border-gray-300 p-1 rounded" placeholder="H" value={hbGeo.blockHeight} onChange={(e)=>updateGeo(setHbGeo)('blockHeight', parseFloat(e.target.value))} />
                            </div>
                            <div>
                                <label className="block text-xs text-gray-700">Rib b</label>
                                <input type="number" className="w-full bg-white border border-gray-300 p-1 rounded" placeholder="b" value={hbGeo.ribWidth} onChange={(e)=>updateGeo(setHbGeo)('ribWidth', parseFloat(e.target.value))} />
                            </div>
                            <div>
                                <label className="block text-xs text-gray-700">Slab t</label>
                                <input type="number" className="w-full bg-white border border-gray-300 p-1 rounded" placeholder="t" value={hbGeo.slabThickness} onChange={(e)=>updateGeo(setHbGeo)('slabThickness', parseFloat(e.target.value))} />
                            </div>
                        </div>
                      </div>
                  )}
                  {slabType === 'PaneledBeam' && (
                      <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                              <div>
                                  <label className="block text-sm font-medium text-gray-700">Short Span</label>
                                  <input type="number" className="w-full bg-white border border-gray-300 p-2 rounded" placeholder="Short Span" value={paneledGeo.shortSpan} onChange={(e)=>updateGeo(setPaneledGeo)('shortSpan', parseFloat(e.target.value))} />
                              </div>
                              <div>
                                  <label className="block text-sm font-medium text-gray-700">Long Span</label>
                                  <input type="number" className="w-full bg-white border border-gray-300 p-2 rounded" placeholder="Long Span" value={paneledGeo.longSpan} onChange={(e)=>updateGeo(setPaneledGeo)('longSpan', parseFloat(e.target.value))} />
                              </div>
                          </div>
                          <div>
                              <label className="block text-sm font-medium text-gray-700">Beam Depth</label>
                              <input type="number" className="w-full bg-white border border-gray-300 p-2 rounded" placeholder="Depth" value={paneledGeo.beamDepth} onChange={(e)=>updateGeo(setPaneledGeo)('beamDepth', parseFloat(e.target.value))} />
                          </div>
                      </div>
                  )}

                </section>

                {/* Loads & Materials (Shared) */}
                <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800 mb-4 pb-2 border-b">
                    <ArrowDownCircle className="w-5 h-5 text-blue-600" />
                    Loads & Materials
                  </h2>
                  <div className="grid grid-cols-2 gap-4">
                    {slabType !== 'Footing' && slabType !== 'Column' && (
                        <>
                          <div>
                              <label className="block text-sm font-medium text-gray-700">Live Load (kN/m²)</label>
                              <input type="number" value={load.liveLoad} onChange={(e) => setLoad(p => ({...p, liveLoad: parseFloat(e.target.value)}))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                          <div>
                              <label className="block text-sm font-medium text-gray-700">Floor Cover (kN/m²)</label>
                              <input type="number" value={load.floorCover} onChange={(e) => setLoad(p => ({...p, floorCover: parseFloat(e.target.value)}))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                        </>
                    )}
                    {slabType === 'Footing' && (
                        <>
                          <div>
                              <label className="block text-sm font-medium text-gray-700">Col Load (kN)</label>
                              <input type="number" value={load.colLoad} onChange={(e) => setLoad(p => ({...p, colLoad: parseFloat(e.target.value)}))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                          <div>
                              <label className="block text-sm font-medium text-gray-700">Q all (kN/m²)</label>
                              <input type="number" value={load.bearingCapacity} onChange={(e) => setLoad(p => ({...p, bearingCapacity: parseFloat(e.target.value)}))} className="w-full bg-white border border-gray-300 rounded p-2" />
                          </div>
                        </>
                    )}
                    {(slabType === 'Beam' || slabType === 'Smell') && (
                        <div className="col-span-2">
                              <label className="block text-sm font-medium text-gray-700">Wall/Slab Load (kN/m)</label>
                              <input type="number" value={load.wallLoad} onChange={(e) => setLoad(p => ({...p, wallLoad: parseFloat(e.target.value)}))} className="w-full bg-white border border-gray-300 rounded p-2" />
                        </div>
                    )}
                    
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Fcu (N/mm²)</label>
                      <input type="number" value={mat.fcu} onChange={(e) => setMat(p => ({...p, fcu: parseFloat(e.target.value)}))} className="w-full bg-white border border-gray-300 rounded p-2" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700">Fy (N/mm²)</label>
                      <input type="number" value={mat.fy} onChange={(e) => setMat(p => ({...p, fy: parseFloat(e.target.value)}))} className="w-full bg-white border border-gray-300 rounded p-2" />
                    </div>
                  </div>
                </section>
              </div>

              {/* Results Column */}
              <div className="lg:col-span-7 space-y-6 print:col-span-12">
                <section className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 h-full print:border-none print:shadow-none">
                  <h2 className="flex items-center gap-2 text-lg font-bold text-gray-800 mb-6 pb-2 border-b print:hidden">
                    <Calculator className="w-5 h-5 text-green-600" />
                    Results
                  </h2>

                  {result ? (
                    <div className="space-y-6">
                      
                      {/* 1. Dashboard Cards */}
                      <div className="grid grid-cols-3 gap-4 p-4 bg-slate-50 rounded-lg print:hidden">
                        <div className="text-center">
                          <p className="text-xs text-gray-500">Element</p>
                          <p className="font-bold text-blue-900" dir="ltr">{result.type}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xs text-gray-500">{slabType === 'Footing' ? 'Contact Pressure' : (slabType === 'Column' ? 'Axial Load' : 'Ultimate Load')}</p>
                          <p className="font-bold text-gray-800" dir="ltr">{result.wu.toFixed(2)} {slabType==='Footing'?'kN/m²':'kN'}</p>
                        </div>
                        <div className="text-center">
                          <p className="text-xs text-gray-500">Main Reinforcement</p>
                          <p className="font-bold text-green-700" dir="ltr">{result.mainReinforcement}</p>
                        </div>
                      </div>

                      {/* 2. Drawing */}
                      <div className="print:hidden">
                        <h3 className="text-md font-bold text-gray-700 mb-3 flex items-center gap-2">
                            <ChevronRight className="w-4 h-4" />
                            Detailed Drawing
                        </h3>
                        <div className="p-4 border rounded-xl bg-white flex justify-center">
                              <SlabDrawing type={slabType as SlabType} geo={slabType === 'SolidSlab' ? solidGeo : slabType === 'FlatSlab' ? flatGeo : slabType === 'HollowBlock' ? hbGeo : slabType === 'PaneledBeam' ? paneledGeo : slabType === 'Beam' ? beamGeo : slabType === 'Stairs' ? stairsGeo : slabType === 'Footing' ? footingGeo : slabType === 'Column' ? columnGeo : smellGeo} result={result} />
                        </div>
                      </div>

                      {/* 3. Report */}
                      <div className="mt-8 border-t pt-6 print:border-none print:pt-0">
                        <button 
                          onClick={() => setShowReport(!showReport)}
                          className="flex items-center gap-2 text-blue-700 hover:text-blue-900 font-semibold mb-4 print:hidden"
                        >
                          {showReport ? 'Hide Calculation Note' : 'View Full Calculation Note'}
                          <FileText className="w-4 h-4" />
                        </button>
                        
                        {showReport && (
                          <div className="animate-fade-in">
                            <CalculationReport result={result} />
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-64 text-gray-400">
                      <p>Ready to Calculate...</p>
                    </div>
                  )}
                </section>
              </div>
           </div>
        )}
      </main>
      
      {/* Footer */}
      <footer className="bg-slate-900 text-slate-300 py-6 print:hidden border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-4 flex flex-col items-center gap-2">
           <span className="text-[10px] text-blue-400/80 tracking-[0.2em] uppercase font-semibold">Development & Design</span>
           <span className="text-md font-bold text-yellow-500 tracking-wide">Eng. Ahmed Hazem Ezzat</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
