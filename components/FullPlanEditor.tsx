
import React, { useState, useRef, useEffect } from 'react';
import { CalculationResult, Continuity, LoadProps, MaterialProps, PanelConfig, ProjectState, SlabType, BeamInstance, ColumnInstance, BuildingState, BuildingCalculationResult, FloorConfig } from '../types';
import { calculate, calculateBuilding } from '../services/calculationService';
import CalculationReport from './CalculationReport';
import { Plus, Trash2, Calculator, Settings, X, ZoomIn, ZoomOut, RotateCcw, Combine, FileText, Copy, ArrowUp, ArrowDown, MousePointer2, Anchor, Ungroup } from 'lucide-react';

interface Props {
  mat: MaterialProps;
}

// Initial Empty Project
const createInitialProject = (): ProjectState => ({
    xAxes: [{ id: 'x0', spacing: 5 }, { id: 'x1', spacing: 5 }],
    yAxes: [{ id: 'y0', spacing: 4 }, { id: 'y1', spacing: 4 }],
    panels: { '0-0': { id: '0-0', name: 'S1', type: 'SolidSlab', thickness: 14, liveLoad: 2, floorCover: 1.5 } },
    beams: {},
    columns: {},
    selection: { type: null, ids: [] }
});

const FullPlanEditor: React.FC<Props> = ({ mat }) => {
  // --- Building State ---
  const [building, setBuilding] = useState<BuildingState>({
      activeFloorId: 'f1',
      floors: [
          { id: 'f1', name: 'Ground Floor', height: 4, order: 0, type: 'standard', project: createInitialProject() }
      ]
  });

  // --- History State ---
  const [history, setHistory] = useState<{ past: BuildingState[], future: BuildingState[] }>({ past: [], future: [] });

  // UI State
  const [zoom, setZoom] = useState(0.8);
  const [pan, setPan] = useState({ x: 50, y: 50 });
  const [isPanning, setIsPanning] = useState(false);
  const [hasDragged, setHasDragged] = useState(false); // Track if user moved mouse during click
  const [showResults, setShowResults] = useState(false);
  const [fullResult, setFullResult] = useState<BuildingCalculationResult | null>(null);
  
  const lastMousePos = useRef({ x: 0, y: 0 });

  // Accessors for Active Project
  const activeFloorIndex = building.floors.findIndex(f => f.id === building.activeFloorId);
  const activeFloor = building.floors[activeFloorIndex];
  const project = activeFloor.project;

  // --- History Management ---
  const recordHistory = () => {
    setHistory(prev => ({
        past: [...prev.past, building],
        future: []
    }));
  };

  const handleUndo = () => {
      if (history.past.length === 0) return;
      const previous = history.past[history.past.length - 1];
      const newPast = history.past.slice(0, -1);
      
      setHistory(prev => ({
          past: newPast,
          future: [building, ...prev.future]
      }));
      setBuilding(previous);
  };

  const handleRedo = () => {
       if (history.future.length === 0) return;
       const next = history.future[0];
       const newFuture = history.future.slice(1);
       
       setHistory(prev => ({
           past: [...prev.past, building],
           future: newFuture
       }));
       setBuilding(next);
  };

  // Bind Ctrl+Z / Ctrl+Y
  useEffect(() => {
      const handleKeyDown = (e: KeyboardEvent) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
              e.preventDefault();
              handleUndo();
          }
          if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.shiftKey && e.key === 'Z'))) {
              e.preventDefault();
              handleRedo();
          }
      };
      window.addEventListener('keydown', handleKeyDown);
      return () => window.removeEventListener('keydown', handleKeyDown);
  }, [building, history]);


  // --- Building Management ---
  const addFloor = () => {
      recordHistory();
      const newId = `f${Date.now()}`;
      setBuilding(prev => ({
          ...prev,
          floors: [
              ...prev.floors,
              { id: newId, name: `Floor ${prev.floors.length}`, height: 3, order: prev.floors.length, type: 'standard', project: createInitialProject() }
          ],
          activeFloorId: newId
      }));
  };

  const addFoundation = () => {
     recordHistory();
     // Ensure only one foundation exists usually, but let's just add it at order -1
     const newId = `f-found-${Date.now()}`;
     // Clone grid from ground floor (usually floor 0) for convenience
     const groundFloor = building.floors.find(f => f.order === 0) || building.floors[0];
     const baseProject = JSON.parse(JSON.stringify(groundFloor.project));
     
     // Reset panels in foundation (usually no slab)
     Object.keys(baseProject.panels).forEach(k => {
         baseProject.panels[k].type = 'Void'; // Default empty
         baseProject.panels[k].name = '';
     });

     setBuilding(prev => ({
        ...prev,
        floors: [
            ...prev.floors,
            { id: newId, name: 'Foundation Level', height: 0, order: -1, type: 'foundation', project: baseProject }
        ],
        activeFloorId: newId
     }));
  };

  const cloneActiveFloor = () => {
      if (!activeFloor) return;
      recordHistory();
      const newId = `f${Date.now()}`;
      // Deep copy project state
      const projectCopy = JSON.parse(JSON.stringify(activeFloor.project));
      
      setBuilding(prev => ({
          ...prev,
          floors: [
              ...prev.floors,
              { id: newId, name: `${activeFloor.name} Copy`, height: 3, order: prev.floors.length, type: activeFloor.type, project: projectCopy }
          ],
          activeFloorId: newId
      }));
  };

  const removeFloor = (id: string) => {
      if (building.floors.length <= 1) return;
      recordHistory();
      setBuilding(prev => {
          const newFloors = prev.floors.filter(f => f.id !== id);
          return {
              ...prev,
              floors: newFloors,
              activeFloorId: newFloors[0].id // fallback
          };
      });
  };

  const updateActiveFloorProp = (field: keyof FloorConfig, val: any) => {
      recordHistory();
      setBuilding(prev => {
          const newFloors = [...prev.floors];
          newFloors[activeFloorIndex] = { ...newFloors[activeFloorIndex], [field]: val };
          return { ...prev, floors: newFloors };
      });
  };

  // --- Project State Wrappers ---
  // We need to intercept project updates and save them to the active floor
  const setProject = (updater: (prev: ProjectState) => ProjectState) => {
      setBuilding(prev => {
          const newFloors = [...prev.floors];
          const currentF = newFloors.find(f => f.id === prev.activeFloorId);
          if (currentF) {
              currentF.project = updater(currentF.project);
          }
          return { ...prev, floors: newFloors };
      });
  };

  // --- Helpers ---
  const getPanelKey = (xi: number, yi: number) => `${xi}-${yi}`;
  const getColKey = (xi: number, yi: number) => `c-${xi}-${yi}`;
  const getBeamKey = (dir: 'h'|'v', lineIndex: number, segmentIndex: number) => `${dir}-${lineIndex}-${segmentIndex}`;

  const addAxis = (dir: 'x' | 'y') => {
    recordHistory();
    setProject(prev => {
      const axes = dir === 'x' ? [...prev.xAxes] : [...prev.yAxes];
      axes.push({ id: `${dir}${Date.now()}`, spacing: 4.0 }); 

      const newPanels = { ...prev.panels };
      if (dir === 'x') {
        const xIndex = axes.length - 1;
        prev.yAxes.forEach((_, yIndex) => {
          const key = getPanelKey(xIndex, yIndex);
          newPanels[key] = { id: key, name: `S${Object.keys(newPanels).length + 1}`, type: activeFloor.type === 'foundation' ? 'Void' : 'SolidSlab', thickness: 14, liveLoad: 2, floorCover: 1.5 };
        });
        return { ...prev, xAxes: axes, panels: newPanels };
      } else {
        const yIndex = axes.length - 1;
        prev.xAxes.forEach((_, xIndex) => {
          const key = getPanelKey(xIndex, yIndex);
          newPanels[key] = { id: key, name: `S${Object.keys(newPanels).length + 1}`, type: activeFloor.type === 'foundation' ? 'Void' : 'SolidSlab', thickness: 14, liveLoad: 2, floorCover: 1.5 };
        });
        return { ...prev, yAxes: axes, panels: newPanels };
      }
    });
  };

  const removeAxis = (dir: 'x' | 'y', index: number) => {
    recordHistory();
    setProject(prev => {
      const axes = dir === 'x' ? [...prev.xAxes] : [...prev.yAxes];
      // Prevent removing the last axis to ensure grid exists
      if (axes.length <= 1) return prev; 
      
      axes.splice(index, 1);
      
      return { ...prev, [dir === 'x' ? 'xAxes' : 'yAxes']: axes };
    });
  };

  const updateAxisSpacing = (dir: 'x' | 'y', index: number, val: number) => {
    recordHistory();
    setProject(prev => {
      const axes = dir === 'x' ? [...prev.xAxes] : [...prev.yAxes];
      axes[index].spacing = val;
      return { ...prev, [dir === 'x' ? 'xAxes' : 'yAxes']: axes };
    });
  };

  // --- Panning Handlers ---
  const handleMouseDown = (e: React.MouseEvent) => {
    setIsPanning(true);
    setHasDragged(false);
    lastMousePos.current = { x: e.clientX, y: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isPanning) return;
    const dx = e.clientX - lastMousePos.current.x;
    const dy = e.clientY - lastMousePos.current.y;
    
    // Threshold to consider it a drag
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        setHasDragged(true);
    }
    
    lastMousePos.current = { x: e.clientX, y: e.clientY };
    setPan(prev => ({ x: prev.x + dx, y: prev.y + dy }));
  };

  const handleMouseUp = () => {
    setIsPanning(false);
  };

  const handleBackgroundClick = () => {
      // Only deselect if we didn't drag (it was a click)
      if (!hasDragged) {
          setProject(prev => ({ ...prev, selection: { type: null, ids: [] } }));
      }
  };

  // --- Toggle/Edit Entities ---

  const handleIntersectionClick = (xi: number, yi: number) => {
      const key = getColKey(xi, yi);
      const exists = !!project.columns[key];
      // Only record history if we are creating a new one, selecting shouldn't record
      if (!exists) recordHistory();

      setProject(prev => {
          const exists = !!prev.columns[key];
          const newCols = { ...prev.columns };
          if (!exists) {
              newCols[key] = { id: key, name: `C${Object.keys(newCols).length+1}`, width: 25, depth: 50, load: 0 };
          }
          return {
              ...prev,
              columns: newCols,
              selection: { type: 'column', ids: [key] }
          };
      });
  };

  const handleGridLineClick = (dir: 'h'|'v', lineIdx: number, segIdx: number) => {
      const key = getBeamKey(dir, lineIdx, segIdx);
      const exists = !!project.beams[key];
      if (!exists) recordHistory();

      setProject(prev => {
          const exists = !!prev.beams[key];
          const newBeams = { ...prev.beams };
          if (!exists) {
              newBeams[key] = { id: key, name: `B${Object.keys(newBeams).length+1}`, width: 25, depth: 60, load: 0 };
          }
          return {
              ...prev,
              beams: newBeams,
              selection: { type: 'beam', ids: [key] }
          };
      });
  };

  const handlePanelClick = (key: string, e: React.MouseEvent) => {
      e.stopPropagation();
      const isMulti = e.ctrlKey || e.metaKey;

      setProject(prev => {
          let newIds = prev.selection.type === 'panel' ? [...prev.selection.ids] : [];
          
          if (isMulti) {
              if (newIds.includes(key)) {
                  newIds = newIds.filter(i => i !== key);
              } else {
                  newIds.push(key);
              }
          } else {
              newIds = [key];
          }

          const newPanels = { ...prev.panels };
          if (!newPanels[key]) {
              // Creating a panel instance if it was missing (rare case but possible)
              newPanels[key] = { id: key, name: `S${Object.keys(newPanels).length + 1}`, type: activeFloor.type === 'foundation' ? 'Void' : 'SolidSlab', thickness: 14, liveLoad: 2, floorCover: 1.5 };
          }
          
          return {
              ...prev,
              panels: newPanels,
              selection: { type: 'panel', ids: newIds }
          };
      });
  };

  const handleMergePanels = () => {
    const ids = project.selection.ids;
    if (ids.length < 2) return;

    recordHistory();

    const coords = ids.map(id => {
      const [x, y] = id.split('-').map(Number);
      return { x, y, id };
    });

    const minX = Math.min(...coords.map(c => c.x));
    const maxX = Math.max(...coords.map(c => c.x));
    const minY = Math.min(...coords.map(c => c.y));
    const maxY = Math.max(...coords.map(c => c.y));

    const width = maxX - minX + 1;
    const height = maxY - minY + 1;
    
    const masterKey = `${minX}-${minY}`;
    const masterPanel = project.panels[masterKey];
    if (!masterPanel) return;

    setProject(prev => {
       const newPanels = { ...prev.panels };
       newPanels[masterKey] = { ...masterPanel, colSpan: width, rowSpan: height };
       coords.forEach(c => { if (c.id !== masterKey) delete newPanels[c.id]; });
       return { ...prev, panels: newPanels, selection: { type: 'panel', ids: [masterKey] } };
    });
  };

  const handleUnmergePanels = () => {
     const ids = project.selection.ids;
     if (ids.length !== 1) return;
     
     const masterId = ids[0];
     const panel = project.panels[masterId];
     if (!panel || ((panel.colSpan || 1) === 1 && (panel.rowSpan || 1) === 1)) return;

     recordHistory();

     const startX = parseInt(masterId.split('-')[0]);
     const startY = parseInt(masterId.split('-')[1]);
     const colSpan = panel.colSpan || 1;
     const rowSpan = panel.rowSpan || 1;

     setProject(prev => {
         const newPanels = { ...prev.panels };
         // 1. Reset Master
         newPanels[masterId] = { ...panel, colSpan: 1, rowSpan: 1 };

         // 2. Fill empty spaces
         for(let i=0; i<colSpan; i++) {
             for(let j=0; j<rowSpan; j++) {
                 if (i===0 && j===0) continue; // Skip master
                 const key = getPanelKey(startX+i, startY+j);
                 newPanels[key] = { 
                    id: key, 
                    name: `S${Object.keys(newPanels).length + 1}`, 
                    type: activeFloor.type === 'foundation' ? 'Void' : 'SolidSlab', 
                    thickness: 14, liveLoad: 2, floorCover: 1.5 
                 };
             }
         }
         return { ...prev, panels: newPanels };
     });
  };

  // --- Calculations ---

  const calculateFullBuilding = () => {
      const res = calculateBuilding(building, mat);
      setBuilding(b => {
          const newFloors = b.floors.map(f => {
              const fRes = res.floors.find(r => r.floorId === f.id);
              if (!fRes) return f;
              
              const p = { ...f.project };
              const panels = { ...p.panels };
              Object.entries(fRes.slabs).forEach(([id, r]) => { if(panels[id]) panels[id].result = r; });
              
              const beams = { ...p.beams };
              Object.entries(fRes.beams).forEach(([id, r]) => { if(beams[id]) beams[id].result = r; });

              const cols = { ...p.columns };
              Object.entries(fRes.columns).forEach(([id, r]) => { if(cols[id]) cols[id].result = r; });

              return { ...f, project: { ...p, panels, beams, columns: cols }, result: fRes };
          });
          return { ...b, floors: newFloors };
      });
      setFullResult(res);
      setShowResults(true);
  };

  const deleteSelected = () => {
      const { type, ids } = project.selection;
      if (ids.length === 0) return;
      
      recordHistory();
      setProject(p => {
          const next = { ...p, selection: { type: null, ids: [] } };
          const newPanels = { ...p.panels };
          const newBeams = { ...p.beams };
          const newCols = { ...p.columns };

          ids.forEach(id => {
              if (type === 'panel') delete newPanels[id];
              if (type === 'beam') delete newBeams[id];
              if (type === 'column') delete newCols[id];
          });

          if (type === 'panel') next.panels = newPanels;
          if (type === 'beam') next.beams = newBeams;
          if (type === 'column') next.columns = newCols;
          
          return next;
      });
  };

  const clearSelection = () => {
      setProject(prev => ({ ...prev, selection: { type: null, ids: [] } }));
  };

  const updateSelectedPanels = (field: keyof PanelConfig, val: any) => {
      recordHistory();
      setProject(prev => {
          const newPanels = { ...prev.panels };
          prev.selection.ids.forEach(id => {
              if (newPanels[id]) {
                  newPanels[id] = { ...newPanels[id], [field]: val };
              }
          });
          return { ...prev, panels: newPanels };
      });
  };

  const updateSelectedBeams = (updater: (beam: BeamInstance) => BeamInstance) => {
     recordHistory();
     setProject(p => {
         const nb = {...p.beams};
         p.selection.ids.forEach(id => { if(nb[id]) nb[id] = updater(nb[id]); });
         return {...p, beams: nb};
     });
  };

  const updateSelectedCols = (updater: (col: ColumnInstance) => ColumnInstance) => {
     recordHistory();
     setProject(p => {
         const nc = {...p.columns};
         p.selection.ids.forEach(id => { if(nc[id]) nc[id] = updater(nc[id]); });
         return {...p, columns: nc};
     });
  };

  // --- Rendering SVG ---
  const renderSVG = () => {
    let cx = 100;
    const xPositions = project.xAxes.map(ax => {
        const pos = cx;
        cx += ax.spacing * 40; 
        return { pos, width: ax.spacing * 40, raw: ax.spacing };
    });

    let cy = 100;
    const yPositions = project.yAxes.map(ax => {
        const pos = cy;
        cy += ax.spacing * 40; 
        return { pos, height: ax.spacing * 40, raw: ax.spacing };
    });

    // Calculated Grid Lines (Coordinates)
    const xLines = xPositions.map(p => p.pos);
    if (xPositions.length > 0) xLines.push(xPositions[xPositions.length-1].pos + xPositions[xPositions.length-1].width);
    
    const yLines = yPositions.map(p => p.pos);
    if (yPositions.length > 0) yLines.push(yPositions[yPositions.length-1].pos + yPositions[yPositions.length-1].height);

    const elements: React.ReactElement[] = [];

    // Style for Clear Labels (Halo Effect)
    const labelStyle = {
        textAnchor: "middle" as const,
        dominantBaseline: "middle" as const,
        fontWeight: "bold",
        paintOrder: "stroke",
        stroke: "white",
        strokeWidth: "3px", // Thick white outline
        strokeLinecap: "round" as const,
        strokeLinejoin: "round" as const,
        fill: "#1e293b"
    };

    // --- Grid Labels ---
    const bubbleRadius = 14;
    const bubbleStyle = { fill: 'white', stroke: '#334155', strokeWidth: 2 };
    const textStyle = { textAnchor: 'middle', dominantBaseline: 'middle', fontSize: 12, fill: '#334155', fontWeight: 'bold' } as const;

    xLines.forEach((x, i) => {
        elements.push(
            <g key={`xlab-${i}`}>
                <line x1={x} y1={yPositions[0].pos - 30} x2={x} y2={yPositions[0].pos - 5} stroke="#cbd5e1" strokeDasharray="4"/>
                <circle cx={x} cy={yPositions[0].pos - 40} r={bubbleRadius} {...bubbleStyle} />
                <text x={x} y={yPositions[0].pos - 39} {...textStyle}>{i + 1}</text>
            </g>
        );
    });

    yLines.forEach((y, i) => {
        elements.push(
            <g key={`ylab-${i}`}>
                 <line x1={xPositions[0].pos - 30} y1={y} x2={xPositions[0].pos - 5} y2={y} stroke="#cbd5e1" strokeDasharray="4"/>
                <circle cx={xPositions[0].pos - 40} cy={y} r={bubbleRadius} {...bubbleStyle} />
                <text x={xPositions[0].pos - 40} y={y+1} {...textStyle}>{String.fromCharCode(65 + i)}</text>
            </g>
        );
    });

    // 1. Panels
    const coveredCells = new Set<string>();

    xPositions.forEach((xp, xi) => {
        yPositions.forEach((yp, yi) => {
            const key = getPanelKey(xi, yi);
            if (coveredCells.has(key)) return; 

            const panel = project.panels[key];
            const isSelected = project.selection.type === 'panel' && project.selection.ids.includes(key);
            
            if (panel) {
                const colSpan = panel.colSpan || 1;
                const rowSpan = panel.rowSpan || 1;
                
                let totalWidth = 0;
                for(let i=0; i<colSpan; i++) {
                    if (xPositions[xi+i]) totalWidth += xPositions[xi+i].width;
                    if (rowSpan > 1 || colSpan > 1) {
                        for(let j=0; j<rowSpan; j++) {
                           if (i===0 && j===0) continue; 
                           coveredCells.add(getPanelKey(xi+i, yi+j));
                        }
                    }
                }

                let totalHeight = 0;
                for(let j=0; j<rowSpan; j++) {
                    if (yPositions[yi+j]) totalHeight += yPositions[yi+j].height;
                }

                let fill = isSelected ? '#bfdbfe' : '#f1f5f9';
                if (panel.type === 'Void') fill = '#e2e8f0';
                if (panel.type === 'Cantilever') fill = '#fed7aa';

                const centerX = xp.pos + totalWidth/2;
                const centerY = yp.pos + totalHeight/2;

                // Panel Type Text Mapping
                const typeMap: Record<string, string> = {
                    'SolidSlab': 'Solid Slab',
                    'FlatSlab': 'Flat Slab',
                    'HollowBlock': 'Hollow Block',
                    'PaneledBeam': 'Paneled',
                    'Cantilever': 'Cantilever',
                    'Void': 'Void',
                };
                const typeLabel = typeMap[panel.type] || panel.type;

                elements.push(
                    <g key={`p-${key}`} onClick={(e) => handlePanelClick(key, e)} className="cursor-pointer hover:opacity-80">
                        <rect x={xp.pos} y={yp.pos} width={totalWidth} height={totalHeight} fill={fill} stroke={isSelected ? '#2563eb' : '#64748b'} strokeWidth={isSelected ? 3 : 1} />
                        {/* Name (Top) */}
                        <text x={centerX} y={centerY - 8} {...labelStyle} fontSize="14">
                            {panel.type === 'Void' ? 'X' : panel.name}
                        </text>
                        {/* Type (Bottom) */}
                        <text x={centerX} y={centerY + 8} {...labelStyle} fontSize="9" fill="#64748b" fontWeight="normal">
                            {typeLabel}
                        </text>
                    </g>
                );
            } else {
                elements.push(
                    <g key={`empty-${key}`} onClick={(e) => handlePanelClick(key, e)} className="cursor-pointer group">
                        <rect x={xp.pos} y={yp.pos} width={xp.width} height={yp.height} fill="transparent" stroke="#94a3b8" strokeWidth={1} strokeDasharray="4" />
                        <text x={xp.pos + xp.width/2} y={yp.pos + yp.height/2} textAnchor="middle" fill="#64748b" fontSize="10" className="opacity-0 group-hover:opacity-100 font-bold">
                            + Add
                        </text>
                    </g>
                );
            }
        });
    });

    // 2. Beams (Horizontal)
    yLines.forEach((yCoord, yi) => {
        for(let xi = 0; xi < xPositions.length; xi++) {
             const key = getBeamKey('h', yi, xi);
             const beam = project.beams[key];
             const isSel = project.selection.ids.includes(key);
             const xStart = xPositions[xi].pos;
             const width = xPositions[xi].width;
             
             let dash = undefined;
             if (activeFloor.type === 'foundation' && beam?.smellLevel === 'neck') dash = "4 2";

             elements.push(
                 <g key={key} onClick={(e) => { e.stopPropagation(); handleGridLineClick('h', yi, xi); }} className="cursor-pointer group">
                     {/* Hit Target */}
                     <rect x={xStart} y={yCoord - 10} width={width} height={20} fill="transparent" />
                     {/* Visual Beam */}
                     <rect x={xStart} y={yCoord - (beam?3:1)} width={width} height={beam?6:2} 
                           fill={beam ? (isSel?'#2563eb':'#475569') : '#e2e8f0'} 
                           strokeDasharray={dash}
                           className={!beam ? "group-hover:fill-blue-300 transition-colors" : ""}
                     />
                     {/* Beam Label (Above) */}
                     {beam && (
                         <text x={xStart + width/2} y={yCoord - 8} {...labelStyle} fontSize="10" fill="#1e40af">
                             {beam.name}
                         </text>
                     )}
                 </g>
             );
        }
    });

    // 2. Beams (Vertical)
    xLines.forEach((xCoord, xi) => {
        for(let yi = 0; yi < yPositions.length; yi++) {
             const key = getBeamKey('v', xi, yi);
             const beam = project.beams[key];
             const isSel = project.selection.ids.includes(key);
             const yStart = yPositions[yi].pos;
             const height = yPositions[yi].height;

             let dash = undefined;
             if (activeFloor.type === 'foundation' && beam?.smellLevel === 'neck') dash = "4 2";
             
             elements.push(
                 <g key={key} onClick={(e) => { e.stopPropagation(); handleGridLineClick('v', xi, yi); }} className="cursor-pointer group">
                     {/* Hit Target */}
                     <rect x={xCoord - 10} y={yStart} width={20} height={height} fill="transparent" />
                     {/* Visual Beam */}
                     <rect x={xCoord - (beam?3:1)} y={yStart} width={beam?6:2} height={height} 
                           fill={beam ? (isSel?'#2563eb':'#475569') : '#e2e8f0'} 
                           strokeDasharray={dash}
                           className={!beam ? "group-hover:fill-blue-300 transition-colors" : ""}
                     />
                     {/* Beam Label (Rotated Left) */}
                     {beam && (
                        <text x={xCoord - 8} y={yStart + height/2} {...labelStyle} fontSize="10" fill="#1e40af" transform={`rotate(-90, ${xCoord - 8}, ${yStart + height/2})`}>
                            {beam.name}
                        </text>
                     )}
                 </g>
             );
        }
    });

    // 3. Columns (or Footings)
    xLines.forEach((x, xi) => {
        yLines.forEach((y, yi) => {
            const key = getColKey(xi, yi);
            const col = project.columns[key];
            const isSel = project.selection.ids.includes(key);
            
            if (activeFloor.type === 'foundation') {
                const size = col ? 40 : 0; 
                if (col) {
                     elements.push(
                         <g key={key} onClick={(e) => { e.stopPropagation(); handleIntersectionClick(xi, yi); }} className="cursor-pointer">
                             <rect x={x-size/2 - 5} y={y-size/2 - 5} width={size+10} height={size+10} fill="#f1f5f9" stroke={isSel ? '#2563eb' : '#94a3b8'} strokeWidth={1} />
                             <rect x={x-size/2} y={y-size/2} width={size} height={size} fill="#cbd5e1" stroke={isSel ? '#2563eb' : '#64748b'} strokeWidth={2} />
                             <rect x={x-5} y={y-5} width={10} height={10} fill="#334155" />
                             <text x={x} y={y+35} {...labelStyle} fontSize="11">{col.name}</text>
                         </g>
                     );
                } else {
                     elements.push(
                         <g key={key} onClick={(e) => { e.stopPropagation(); handleIntersectionClick(xi, yi); }} className="cursor-pointer">
                            <circle cx={x} cy={y} r={6} fill="transparent" stroke="#cbd5e1" strokeWidth={1} />
                         </g>
                     );
                }

            } else {
                elements.push(
                    <g key={key} onClick={(e) => { e.stopPropagation(); handleIntersectionClick(xi, yi); }} className="cursor-pointer">
                        <rect x={x-10} y={y-10} width={20} height={20} fill={col ? (isSel ? '#2563eb' : '#1e293b') : 'transparent'} stroke={col ? 'none' : '#94a3b8'} rx={2} />
                        {col && (
                            <text x={x+15} y={y-15} {...labelStyle} fontSize="12" textAnchor="start">
                                {col.name}
                            </text>
                        )}
                        {col?.result && <text x={x} y={y-25} textAnchor="middle" fontSize="9" fontWeight="bold" fill="#dc2626">{col.result.mainReinforcement.split(' ')[0]}</text>}
                    </g>
                );
            }
        });
    });

    return (
        <svg width={cx+50} height={cy+50}>
            {elements}
        </svg>
    );
  };

  // --- UI ---
  const selectedIds = project.selection.ids;
  const isPanelSel = project.selection.type === 'panel';
  const isBeamSel = project.selection.type === 'beam';
  const isColSel = project.selection.type === 'column';

  const firstPanel = isPanelSel && selectedIds.length > 0 ? project.panels[selectedIds[0]] : null;
  const firstBeam = isBeamSel && selectedIds.length > 0 ? project.beams[selectedIds[0]] : null;
  const firstCol = isColSel && selectedIds.length > 0 ? project.columns[selectedIds[0]] : null;

  return (
    <div className="flex h-[80vh] bg-white rounded-xl shadow overflow-hidden border">
       
       {/* 1. Floor Manager Sidebar */}
       <div className="w-56 bg-slate-900 text-slate-300 flex flex-col border-r border-slate-700">
          <div className="p-4 border-b border-slate-700 font-bold text-white flex gap-2">
              <Combine size={18}/> Stories
          </div>
          <div className="flex-1 overflow-y-auto">
              {building.floors
                .sort((a,b) => b.order - a.order) // Display Roof Top, Ground Bottom
                .map((floor) => (
                  <div 
                    key={floor.id} 
                    onClick={() => setBuilding(p => ({...p, activeFloorId: floor.id}))}
                    className={`p-3 border-b border-slate-800 cursor-pointer hover:bg-slate-800 transition-colors ${building.activeFloorId === floor.id ? 'bg-blue-900 border-l-4 border-l-blue-400' : ''}`}
                  >
                     <div className="flex justify-between items-center mb-1">
                         <span className="font-bold text-white">{floor.name}</span>
                         {building.floors.length > 1 && <button onClick={(e) => {e.stopPropagation(); removeFloor(floor.id)}} className="text-slate-500 hover:text-red-400"><Trash2 size={12}/></button>}
                     </div>
                     <div className="text-xs flex gap-2">
                         <span>H: {floor.height}m</span>
                         {floor.type === 'foundation' ? <span className="text-yellow-400 font-bold flex gap-1"><Anchor size={12}/> FDN</span> : <span>Level {floor.order}</span>}
                     </div>
                  </div>
              ))}
          </div>
          <div className="p-3 border-t border-slate-700 space-y-2">
              <button onClick={addFloor} className="w-full bg-slate-800 hover:bg-slate-700 py-2 rounded text-xs flex items-center justify-center gap-1"><Plus size={14}/> New Floor</button>
              <button onClick={addFoundation} className="w-full bg-slate-800 hover:bg-slate-700 py-2 rounded text-xs flex items-center justify-center gap-1 text-yellow-400"><Anchor size={14}/> Add Foundation</button>
              <button onClick={cloneActiveFloor} className="w-full bg-slate-800 hover:bg-slate-700 py-2 rounded text-xs flex items-center justify-center gap-1"><Copy size={14}/> Duplicate Current</button>
          </div>
       </div>

       {/* 2. Grid Properties Sidebar */}
       <div className="w-80 bg-slate-50 border-r flex flex-col overflow-y-auto z-10 shadow-lg">
          <div className="p-4 border-b bg-white flex justify-between items-center">
              <h2 className="font-bold flex items-center gap-2"><Settings size={18} /> {activeFloor.name}</h2>
              {selectedIds.length > 0 && (
                  <button onClick={clearSelection} className="text-gray-500 hover:text-red-500 text-xs flex items-center gap-1 border px-2 py-1 rounded">
                      <X size={12}/> Clear
                  </button>
              )}
          </div>
          
          <div className="p-4 space-y-6 flex-1">
              {/* Floor Settings */}
              {selectedIds.length === 0 && (
                  <div className="space-y-4 animate-fade-in">
                      <div className="bg-white p-3 rounded border">
                          <label className="block text-xs font-bold text-gray-500">Floor Name</label>
                          <input type="text" value={activeFloor.name} onChange={(e) => updateActiveFloorProp('name', e.target.value)} className="w-full p-1 border rounded mb-2 text-sm bg-white" />
                          <div className="flex gap-2">
                              <div className="flex-1">
                                <label className="block text-xs font-bold text-gray-500">Height (m)</label>
                                <input type="number" value={activeFloor.height} onChange={(e) => updateActiveFloorProp('height', parseFloat(e.target.value))} className="w-full p-1 border rounded text-sm bg-white" />
                              </div>
                          </div>
                      </div>
                      <p className="text-sm text-gray-500 pt-2 border-t">Grid Configuration</p>
                      <div>
                          <label className="text-xs font-bold text-gray-700">X-Axes</label>
                          {project.xAxes.map((ax, i) => (
                              <div key={ax.id} className="flex gap-2 mt-1 items-center">
                                  <span className="text-xs font-mono w-4 text-center text-gray-400">{i+1}</span>
                                  <input type="number" value={ax.spacing} onChange={(e) => updateAxisSpacing('x', i, parseFloat(e.target.value))} className="w-20 p-1 border rounded bg-white text-sm" />
                                  <span className="text-xs self-center">m</span>
                                  <button onClick={() => removeAxis('x', i)} className="ml-auto text-gray-400 hover:text-red-500"><Trash2 size={14}/></button>
                              </div>
                          ))}
                          <button onClick={() => addAxis('x')} className="mt-2 text-blue-600 text-xs flex items-center gap-1"><Plus size={12}/> Add</button>
                      </div>
                      <div className="mt-4">
                          <label className="text-xs font-bold text-gray-700">Y-Axes</label>
                          {project.yAxes.map((ax, i) => (
                              <div key={ax.id} className="flex gap-2 mt-1 items-center">
                                  <span className="text-xs font-mono w-4 text-center text-gray-400">{String.fromCharCode(65+i)}</span>
                                  <input type="number" value={ax.spacing} onChange={(e) => updateAxisSpacing('y', i, parseFloat(e.target.value))} className="w-20 p-1 border rounded bg-white text-sm" />
                                  <span className="text-xs self-center">m</span>
                                  <button onClick={() => removeAxis('y', i)} className="ml-auto text-gray-400 hover:text-red-500"><Trash2 size={14}/></button>
                              </div>
                          ))}
                          <button onClick={() => addAxis('y')} className="mt-2 text-blue-600 text-xs flex items-center gap-1"><Plus size={12}/> Add</button>
                      </div>
                  </div>
              )}

              {/* Selection: Panels */}
              {isPanelSel && selectedIds.length > 0 && firstPanel && (
                  <div className="space-y-4">
                      <div className="flex justify-between items-center border-b pb-2">
                          <span className="font-bold text-sm">{selectedIds.length > 1 ? `${selectedIds.length} Panels` : firstPanel.name}</span>
                          <button onClick={deleteSelected} className="text-red-500 hover:bg-red-50 p-1 rounded"><Trash2 size={16}/></button>
                      </div>

                      {activeFloor.type === 'foundation' ? (
                          <div className="p-2 bg-yellow-50 text-yellow-800 text-xs rounded">
                             Slabs are typically Voids in foundation level.
                          </div>
                      ) : (
                          <>
                            {selectedIds.length > 1 && (
                                <button onClick={handleMergePanels} className="w-full bg-indigo-50 text-indigo-700 border border-indigo-200 py-2 rounded text-sm flex items-center justify-center gap-2 hover:bg-indigo-100">
                                    <Combine size={16}/> Merge Selected
                                </button>
                            )}
                            
                            {selectedIds.length === 1 && (firstPanel.colSpan || 1) * (firstPanel.rowSpan || 1) > 1 && (
                                <button onClick={handleUnmergePanels} className="w-full bg-slate-50 text-slate-700 border border-slate-200 py-2 rounded text-sm flex items-center justify-center gap-2 hover:bg-slate-100">
                                    <Ungroup size={16}/> Unmerge Panel
                                </button>
                            )}

                            <div>
                                <label className="block text-xs font-bold text-gray-500">Type</label>
                                <select 
                                    value={firstPanel.type} 
                                    onChange={(e) => updateSelectedPanels('type', e.target.value)} 
                                    className="w-full p-2 border rounded text-sm bg-white"
                                >
                                    <option value="SolidSlab">Solid Slab</option>
                                    <option value="FlatSlab">Flat Slab</option>
                                    <option value="HollowBlock">Hollow Block</option>
                                    <option value="PaneledBeam">Paneled Beam</option>
                                    <option value="Cantilever">Cantilever (كابولي)</option>
                                    <option value="Void">Void (منور)</option>
                                </select>
                            </div>
                            {firstPanel.type !== 'Void' && (
                                <>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500">Thickness (cm)</label>
                                        <input type="number" value={firstPanel.thickness} onChange={(e) => updateSelectedPanels('thickness', parseFloat(e.target.value))} className="w-full p-2 border rounded text-sm bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500">Live Load (kN/m²)</label>
                                        <input type="number" value={firstPanel.liveLoad} onChange={(e) => updateSelectedPanels('liveLoad', parseFloat(e.target.value))} className="w-full p-2 border rounded text-sm bg-white" />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-gray-500">Floor Cover (kN/m²)</label>
                                        <input type="number" value={firstPanel.floorCover} onChange={(e) => updateSelectedPanels('floorCover', parseFloat(e.target.value))} className="w-full p-2 border rounded text-sm bg-white" />
                                    </div>
                                </>
                            )}
                          </>
                      )}
                  </div>
              )}

              {/* Selection: Beams (Smells) */}
              {isBeamSel && selectedIds.length > 0 && firstBeam && (
                  <div className="space-y-4">
                      <div className="flex justify-between items-center border-b pb-2">
                          <span className="font-bold text-sm">{selectedIds.length > 1 ? `${selectedIds.length} Beams` : firstBeam.name}</span>
                          <button onClick={deleteSelected} className="text-red-500 hover:bg-red-50 p-1 rounded"><Trash2 size={16}/></button>
                      </div>
                      
                      {activeFloor.type === 'foundation' && (
                          <div className="bg-yellow-50 p-2 rounded text-xs text-yellow-800 mb-2">
                             Designing as Grade Beam (Smell)
                          </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                          <div>
                              <label className="block text-xs font-bold text-gray-500">Width (cm)</label>
                              <input type="number" value={firstBeam.width} onChange={(e) => updateSelectedBeams(b => ({...b, width: parseFloat(e.target.value)}))} className="w-full p-2 border rounded text-sm bg-white" />
                          </div>
                          <div>
                              <label className="block text-xs font-bold text-gray-500">Depth (cm)</label>
                              <input type="number" value={firstBeam.depth} onChange={(e) => updateSelectedBeams(b => ({...b, depth: parseFloat(e.target.value)}))} className="w-full p-2 border rounded text-sm bg-white" />
                          </div>
                      </div>
                      
                      {activeFloor.type === 'foundation' ? (
                          <div>
                              <label className="block text-xs font-bold text-gray-500">Smell Level</label>
                              <select 
                                 value={firstBeam.smellLevel || 'footing'} 
                                 onChange={(e) => updateSelectedBeams(b => ({...b, smellLevel: e.target.value as any}))}
                                 className="w-full p-2 border rounded text-sm bg-white"
                              >
                                  <option value="footing">Footing Level</option>
                                  <option value="neck">Column Neck Level</option>
                              </select>
                          </div>
                      ) : (
                          <div>
                              <label className="block text-xs font-bold text-gray-500">Wall Load (kN/m)</label>
                              <input type="number" value={firstBeam.load || 0} onChange={(e) => updateSelectedBeams(b => ({...b, load: parseFloat(e.target.value)}))} className="w-full p-2 border rounded text-sm bg-white" />
                          </div>
                      )}
                  </div>
              )}

              {/* Selection: Columns (Footings) */}
              {isColSel && selectedIds.length > 0 && firstCol && (
                  <div className="space-y-4">
                      <div className="flex justify-between items-center border-b pb-2">
                          <span className="font-bold text-sm">
                              {selectedIds.length > 1 ? `${selectedIds.length} ${activeFloor.type==='foundation'?'Footings':'Cols'}` : firstCol.name}
                          </span>
                          <button onClick={deleteSelected} className="text-red-500 hover:bg-red-50 p-1 rounded"><Trash2 size={16}/></button>
                      </div>

                      {activeFloor.type === 'foundation' ? (
                          <div className="space-y-3">
                              <div className="bg-yellow-50 p-2 rounded text-xs text-yellow-800">
                                  Footing Design Parameters (Isolated)
                              </div>
                              
                              <div>
                                  <label className="block text-xs font-bold text-gray-500">Footing Type</label>
                                  <select 
                                      value={firstCol.footingParams?.type || 'Isolated'} 
                                      onChange={(e) => updateSelectedCols(c => ({
                                          ...c, 
                                          footingParams: { ...(c.footingParams || {qAll: 150, pcThickness: 0, rcDepth: 50, type: 'Isolated'}), type: e.target.value as any }
                                      }))} 
                                      className="w-full p-2 border rounded text-sm bg-white"
                                  >
                                      <option value="Isolated">Isolated</option>
                                      <option value="Combined">Combined</option>
                                      <option value="Strip">Strip</option>
                                      <option value="Strap">Strap</option>
                                      <option value="Raft">Raft</option>
                                  </select>
                              </div>

                              <div>
                                  <label className="block text-xs font-bold text-gray-500">Bearing Capacity (kN/m²)</label>
                                  <input type="number" value={firstCol.footingParams?.qAll || 150} onChange={(e) => updateSelectedCols(c => ({
                                      ...c, 
                                      footingParams: { ...(c.footingParams || {qAll: 150, pcThickness: 0, rcDepth: 50, type: 'Isolated'}), qAll: parseFloat(e.target.value) }
                                  }))} className="w-full p-2 border rounded text-sm bg-white" />
                              </div>
                              <div>
                                  <label className="block text-xs font-bold text-gray-500">PC Thickness (cm)</label>
                                  <input type="number" value={firstCol.footingParams?.pcThickness || 0} onChange={(e) => updateSelectedCols(c => ({
                                      ...c, 
                                      footingParams: { ...(c.footingParams || {qAll: 150, pcThickness: 0, rcDepth: 50, type: 'Isolated'}), pcThickness: parseFloat(e.target.value) }
                                  }))} className="w-full p-2 border rounded text-sm bg-white" />
                              </div>
                          </div>
                      ) : (
                          <>
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block text-xs font-bold text-gray-500">Width (cm)</label>
                                    <input type="number" value={firstCol.width} onChange={(e) => updateSelectedCols(c => ({...c, width: parseFloat(e.target.value)}))} className="w-full p-2 border rounded text-sm bg-white" />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold text-gray-500">Depth (cm)</label>
                                    <input type="number" value={firstCol.depth} onChange={(e) => updateSelectedCols(c => ({...c, depth: parseFloat(e.target.value)}))} className="w-full p-2 border rounded text-sm bg-white" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-bold text-gray-500">Added Load (kN)</label>
                                <input type="number" value={firstCol.load || 0} onChange={(e) => updateSelectedCols(c => ({...c, load: parseFloat(e.target.value)}))} className="w-full p-2 border rounded text-sm bg-white" />
                            </div>
                          </>
                      )}
                  </div>
              )}
          </div>
       </div>

       {/* 3. Canvas Area (2D Only) */}
       <div className="flex-1 bg-slate-50 relative overflow-hidden" 
            style={{
                backgroundImage: 'radial-gradient(#94a3b8 1px, transparent 1px)',
                backgroundSize: '20px 20px'
            }}
            onClick={handleBackgroundClick}
            onMouseDown={handleMouseDown} 
            onMouseMove={handleMouseMove} 
            onMouseUp={handleMouseUp} 
            onMouseLeave={handleMouseUp}
        >
          {/* Toolbar */}
          <div className="absolute top-4 right-4 flex flex-col gap-2 z-20">
              <div className="bg-white rounded shadow p-1 flex flex-col gap-1">
                  <button onClick={() => setZoom(z => z + 0.1)} className="p-2 hover:bg-gray-100 rounded" title="Zoom In"><ZoomIn size={20}/></button>
                  <button onClick={() => setZoom(z => Math.max(0.2, z - 0.1))} className="p-2 hover:bg-gray-100 rounded" title="Zoom Out"><ZoomOut size={20}/></button>
                  <button onClick={() => { setZoom(0.8); setPan({x: 50, y: 50}); }} className="p-2 hover:bg-gray-100 rounded" title="Reset View"><RotateCcw size={20}/></button>
              </div>
              
              <button onClick={calculateFullBuilding} className="bg-green-600 text-white p-3 rounded shadow hover:bg-green-700 flex items-center justify-center mt-2" title="Design Whole Building">
                  <Calculator size={24}/>
              </button>
          </div>
          
          <div className="absolute bottom-4 right-4 bg-white/80 p-2 rounded text-xs text-gray-500 pointer-events-none flex items-center gap-2">
              <MousePointer2 size={12}/>
              {isPanning ? 'Panning...' : 'Drag empty space to Pan • Click empty space to Deselect'}
          </div>

          {/* Render SVG Canvas */}
          <div style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: '0 0', cursor: isPanning ? 'grabbing' : 'grab' }}>
              {renderSVG()}
          </div>
       </div>

       {/* 4. Results Modal (Full Screen) */}
       {showResults && fullResult && (
           <div className="fixed inset-0 z-[100] bg-white flex flex-col animate-fade-in">
               <div className="p-4 border-b flex justify-between items-center bg-slate-900 text-white shadow-md">
                   <h2 className="font-bold text-lg flex items-center gap-2"><FileText /> Project Calculation Report</h2>
                   <button onClick={() => setShowResults(false)} className="bg-slate-700 hover:bg-red-500 text-white p-1 rounded transition-colors"><X size={20}/></button>
               </div>
               <div className="flex-1 overflow-y-auto p-8 bg-gray-50">
                   <div className="max-w-6xl mx-auto">
                        <CalculationReport result={fullResult} />
                   </div>
               </div>
           </div>
       )}
    </div>
  );
};

export default FullPlanEditor;
