
import React, { useState } from 'react';
import { CalculationResult, GeometryUnion, SlabType } from '../types';
import { Eye, Ruler } from 'lucide-react';

interface SlabDrawingProps {
  type: SlabType;
  geo: GeometryUnion;
  result: CalculationResult | null;
  forceViewMode?: 'schematic' | 'shop';
  width?: number;
  height?: number;
}

// --- Helper: Generate SVG String for Word Export & React Rendering ---
export const generateSlabSVG = (
    type: SlabType, 
    geo: GeometryUnion, 
    result: CalculationResult | null, 
    viewMode: 'schematic' | 'shop',
    customWidth: number = 600,
    customHeight: number = 450
): string => {
  if (!result) return '';

  const width = customWidth;
  const height = customHeight;
  const padding = 40; // Reduced padding for smaller drawings
  
  // Generic Dimensions
  let Lx = 5, Ly = 4;
  const g = geo as any;

  if (type === 'Beam' || type === 'Smell') { Lx = g.span || 4; Ly = (g.depth || 60)/100; }
  else if (type === 'Stairs') { Lx = g.span; Ly = (g.rise || 15)/100 * 10; } 
  else if (type === 'Footing') { Lx = result.details?.L_rc || 2; Ly = result.details?.B_rc || 2; }
  else if (type === 'Column') { Lx = (g.width || 30)/100; Ly = (g.depth || 60)/100; }
  else if (g.longSpan) { Lx = g.longSpan; Ly = g.shortSpan; }
  else if (g.spanL1) { Lx = Math.max(g.spanL1, g.spanL2); Ly = Math.min(g.spanL1, g.spanL2); }
  else if (type === 'Cantilever') { Lx = g.length || 1; Ly = g.width || 1; }

  const scale = Math.min((width - padding * 2) / Math.max(Lx, 0.1), (height - padding * 2) / Math.max(Ly, 0.1));
  const svgW = Lx * scale;
  const svgH = Ly * scale;
  const startX = (width - svgW) / 2;
  const startY = (height - svgH) / 2;

  // Helpers for SVG String Construction
  const line = (x1: number, y1: number, x2: number, y2: number, color: string, width: number = 2, dash: string = '') => 
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="${width}" stroke-dasharray="${dash}" stroke-linecap="round" />`;

  const rect = (x: number, y: number, w: number, h: number, fill: string, stroke: string, strokeWidth: number = 0, rx: number = 0) =>
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" rx="${rx}" />`;

  const text = (x: number, y: number, content: string, color: string, fontSize: number = 10, anchor: string = 'middle', weight: string = 'normal', rotation: number = 0) => {
      const transform = rotation ? `transform="rotate(${rotation}, ${x}, ${y})"` : '';
      return `<text x="${x}" y="${y}" fill="${color}" font-size="${fontSize}" text-anchor="${anchor}" font-weight="${weight}" font-family="monospace" style="paint-order: stroke; stroke: white; stroke-width: 2px;" ${transform}>${content}</text>`;
  };
  
  const circle = (cx: number, cy: number, r: number, fill: string) => 
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" />`;

  const drawDim = (x1: number, y1: number, x2: number, y2: number, val: string, offset: number, vertical: boolean) => {
      const nx = vertical ? offset : 0;
      const ny = vertical ? 0 : offset;
      const mx = (x1+x2)/2 + nx;
      const my = (y1+y2)/2 + ny;
      return `
        ${line(x1, y1, x1+nx, y1+ny, '#9ca3af', 1)}
        ${line(x2, y2, x2+nx, y2+ny, '#9ca3af', 1)}
        ${line(x1+nx, y1+ny, x2+nx, y2+ny, '#4b5563', 1)}
        ${text(mx + (vertical ? 5 : 0), my - (vertical ? 0 : 5), val, '#4b5563', 9, 'middle')}
      `;
  };

  const drawRebar = (x1: number, y1: number, x2: number, y2: number, color: string, label: string) => {
      const midX = (x1 + x2) / 2;
      const midY = (y1 + y2) / 2;
      return `
        ${line(x1, y1, x2, y2, color, 2)}
        ${circle(midX, midY, 2, color)}
        ${text(midX, midY - 6, label, color, 10, 'middle', 'bold')}
      `;
  };

  const drawShawka = (x: number, y: number, w: number, h: number, color: string, label: string) => {
      // Draw a "Fork" (Shawka) shape. Usually goes from free end, back into support.
      // Assuming drawing draws just the cantilever part, we draw the fork extending "backwards" virtually or just the shape.
      // Shape:  __________________
      //        |
      //        | (hook down at free end)
      
      const hookSize = 10;
      // Start at free end (Right side assumption for single draw)
      const freeEnd = x + w - 10;
      const backStart = x + 10;
      
      return `
         ${line(freeEnd, y + h/2, backStart, y + h/2, color, 2.5)}
         ${line(freeEnd, y + h/2, freeEnd, y + h/2 + hookSize, color, 2.5)} 
         ${text(x + w/2, y + h/2 - 10, label, color, 10, 'middle', 'bold')}
         ${text(x + w/2, y + h/2 - 22, "(Top - Shawka)", color, 8, 'middle')}
      `;
  };

  let content = '';

  // --- Renderers ---
  if (type === 'Void') {
      content += rect(startX, startY, svgW, svgH, '#f1f5f9', '#94a3b8', 2);
      content += line(startX, startY, startX+svgW, startY+svgH, '#94a3b8', 1);
      content += line(startX+svgW, startY, startX, startY+svgH, '#94a3b8', 1);
      content += text(startX + svgW/2, startY + svgH/2, "VOID (منور)", '#64748b', 14, 'middle', 'bold');
  }
  else if (type === 'Cantilever') {
      // Draw Cantilever
      content += rect(startX, startY, svgW, svgH, '#fff7ed', '#f97316', 2);
      
      // Draw Shawka
      content += drawShawka(startX, startY, svgW, svgH, "#dc2626", result.mainReinforcement);
      
      // Secondary Steel
      const vLineX = startX + svgW * 0.35;
      content += drawRebar(vLineX, startY + 15, vLineX, startY + svgH - 15, "#2563eb", result.secondaryReinforcement);

      if (viewMode === 'shop') {
          content += drawDim(startX, startY + svgH, startX + svgW, startY + svgH, `${Lx}m`, 20, false);
      }
  }
  else if (type === 'SolidSlab' || type === 'FlatSlab' || type === 'HollowBlock' || type === 'PaneledBeam') {
      const vLineX = startX + svgW * 0.35; 
      const hLineY = startY + svgH * 0.65;
      
      content += rect(startX, startY, svgW, svgH, '#f8fafc', '#334155', 2);
      content += drawRebar(startX + 15, hLineY, startX + svgW - 15, hLineY, "#dc2626", result.mainReinforcement);
      content += drawRebar(vLineX, startY + 15, vLineX, startY + svgH - 15, "#2563eb", result.secondaryReinforcement);

      if (viewMode === 'shop') {
          content += drawDim(startX, startY + svgH, startX + svgW, startY + svgH, `${Lx}m`, 20, false);
          content += drawDim(startX + svgW, startY, startX + svgW, startY + svgH, `${Ly}m`, 20, true);
      }
  } 
  else if (type === 'Beam' || type === 'Smell') {
      const beamH = height * 0.15; // Proportional height
      const beamY = height / 2 - beamH / 2;
      
      content += rect(startX, beamY, svgW, beamH, '#e5e7eb', '#374151', 2);
      content += text(startX + svgW/2, beamY - 15, 'Elevation', '#000', 10, 'middle', 'bold');
      
      // Bottom Steel
      content += drawRebar(startX + 5, beamY + beamH - 5, startX + svgW - 5, beamY + beamH - 5, "#dc2626", result.mainReinforcement.split('(')[0]);
      // Top Steel
      content += line(startX+5, beamY+5, startX+svgW-5, beamY+5, "#2563eb", 1.5, "4");
      
      // Stirrups
      for(let i=0; i<8; i++) {
          const x = startX + 15 + i * (svgW - 30)/7;
          content += line(x, beamY+3, x, beamY+beamH-3, "#16a34a", 1);
      }
      content += text(startX + svgW/2, beamY + beamH + 15, result.secondaryReinforcement.split('+')[1] || "Stirrups", '#16a34a', 9);

      // Section
      const secW = 40;
      const secH = 60;
      const secX = width - 50, secY = height - 70;
      content += rect(secX, secY, secW, secH, '#fff', '#000', 1);
      content += text(secX + secW/2, secY + secH + 12, 'Sec', '#000', 9);
      content += circle(secX + 10, secY + secH - 10, 2, '#dc2626');
      content += circle(secX + 20, secY + secH - 10, 2, '#dc2626');
      content += circle(secX + 30, secY + secH - 10, 2, '#dc2626');

      if (viewMode === 'shop') {
          content += drawDim(startX, beamY + beamH, startX + svgW, beamY + beamH, `${Lx}m`, 30, false);
      }
  }
  else if (type === 'Stairs') {
      const stepsCount = 6;
      const stepW = svgW / stepsCount;
      const stepH = svgH / stepsCount;
      let d = `M ${startX} ${startY + svgH} `;
      for(let i=0; i<stepsCount; i++) {
          d += `L ${startX + stepW*i} ${startY + svgH - stepH*i} L ${startX + stepW*(i+1)} ${startY + svgH - stepH*i} `;
      }
      d += `L ${startX + svgW} ${startY + svgH - stepH*stepsCount + 15} L ${startX} ${startY + svgH + 15} Z`;
      
      content += `<path d="${d}" fill="#e5e7eb" stroke="#374151" stroke-width="2" />`;
      content += line(startX+10, startY+svgH+5, startX+svgW-10, startY+15, "#dc2626", 2);
      content += text(startX+svgW/2, startY+svgH/2 + 30, result.mainReinforcement.split('(')[0], '#dc2626');
  }
  else if (type === 'Footing') {
      const fL = svgW;
      const fB = svgH;
      const cW = fL * 0.2; 
      const cD = fB * 0.2;
      
      content += rect(startX, startY, fL, fB, '#fff', '#374151', 2);
      content += rect(startX + fL/2 - cW/2, startY + fB/2 - cD/2, cW, cD, '#333', 'none');
      
      content += drawRebar(startX + 5, startY + fB - 15, startX + fL - 5, startY + fB - 15, "#dc2626", result.mainReinforcement.split('(')[0]);
      content += drawRebar(startX + fL - 15, startY + 5, startX + fL - 15, startY + fB - 5, "#2563eb", "As Y");

      if (viewMode === 'shop' && result.secondaryReinforcement.includes('x')) {
          const dims = result.secondaryReinforcement.split('x');
          content += drawDim(startX, startY + fB, startX + fL, startY + fB, dims[0].split(':')[1] + 'm', 20, false);
          content += drawDim(startX + fL, startY, startX + fL, startY + fB, dims[1] + 'm', 20, true);
      }
  }
  else if (type === 'Column') {
      const colW = width * 0.3, colH = height * 0.5;
      const cx = width / 2, cy = height / 2;
      const stW = colW - 14, stH = colH - 14;

      content += text(cx, cy - colH/2 - 15, 'Section', '#000', 10, 'middle', 'bold');
      content += rect(cx - colW/2, cy - colH/2, colW, colH, '#e2e8f0', '#1e293b', 2);
      content += rect(cx - stW/2, cy - stH/2, stW, stH, 'none', '#dc2626', 1.5, 2);
      
      const bars = [[-1,-1], [1,-1], [-1,1], [1,1]];
      bars.forEach(([dx, dy]) => {
          content += circle(cx + dx*stW/2, cy + dy*stH/2, 3, '#1e293b');
      });
      
      content += text(cx + colW/2 + 10, cy, result.mainReinforcement.split('(')[0], '#1e293b', 10, 'start');
      content += text(cx, cy + colH/2 + 15, result.secondaryReinforcement, '#dc2626', 9, 'middle');

      if (viewMode === 'shop') {
          content += drawDim(cx - colW/2, cy - colH/2 - 25, cx + colW/2, cy - colH/2 - 25, `${(g.width).toFixed(0)}cm`, 0, false);
          content += drawDim(cx - colW/2 - 25, cy - colH/2, cx - colW/2 - 25, cy + colH/2, `${(g.depth).toFixed(0)}cm`, 0, true);
      }
  }

  // Stamp (Simplified for small sizes)
  if (width > 300) {
      content += `
        <g transform="translate(${width - 110}, ${height - 40})">
           ${rect(0, 0, 100, 35, 'white', '#ccc', 1)}
           ${text(50, 15, 'STRUCTURAL', '#000', 8, 'middle', 'bold')}
           ${text(50, 28, 'N.T.S', '#555', 7, 'middle')}
        </g>
      `;
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="background-color: white; border: 1px solid #ccc;">
      <defs>
        <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#f9fafb" stroke-width="1"/>
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#grid)" />
      ${content}
    </svg>
  `;
};

const SlabDrawing = ({ type, geo, result, forceViewMode, width, height }: SlabDrawingProps) => {
  const [viewModeState, setViewModeState] = useState<'schematic' | 'shop'>('shop');
  const viewMode = forceViewMode || viewModeState;

  // Defaults for On-Screen display
  const finalWidth = width || 500;
  const finalHeight = height || 350;

  if (!result) return <div className="h-64 flex items-center justify-center bg-gray-100 text-gray-400 rounded-lg border-2 border-dashed">الرسم سيظهر بعد الحساب</div>;

  const svgString = generateSlabSVG(type, geo, result, viewMode, finalWidth, finalHeight);

  return (
    <div className="flex flex-col items-center w-full">
      {!forceViewMode && (
          <div className="flex gap-2 mb-4 print:hidden">
             <button onClick={() => setViewModeState('schematic')} className={`flex items-center gap-2 px-3 py-1 rounded text-sm ${viewMode === 'schematic' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}><Eye size={16} /> Schematic</button>
             <button onClick={() => setViewModeState('shop')} className={`flex items-center gap-2 px-3 py-1 rounded text-sm ${viewMode === 'shop' ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'}`}><Ruler size={16} /> Shop Drawing</button>
          </div>
      )}

      {/* Render the Generated SVG String */}
      <div 
        className="bg-white border shadow-sm rounded-lg overflow-hidden" 
        dangerouslySetInnerHTML={{ __html: svgString }} 
        style={{ width: finalWidth, height: finalHeight }}
      />
      
      {result.steelWeight !== null && result.steelWeight > 0 && !forceViewMode && (
        <div className="mt-4 p-4 bg-slate-800 text-white rounded-lg shadow-lg flex items-center justify-between w-full max-w-md print:hidden">
            <div>
               <p className="text-xs text-slate-400">Total Estimated Steel Weight</p>
               <p className="text-xl font-bold text-yellow-400">{result.steelWeight.toFixed(3)} Tons</p>
            </div>
            <div className="text-right text-xs text-slate-400">
               <p>Includes +15% Waste</p>
            </div>
        </div>
      )}
    </div>
  );
};

export default SlabDrawing;
