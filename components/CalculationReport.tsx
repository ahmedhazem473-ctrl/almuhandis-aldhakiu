
import React, { useRef } from 'react';
import { CalculationResult, BuildingCalculationResult, FloorCalculationResult } from '../types';
import { Download } from 'lucide-react';
import SlabDrawing, { generateSlabSVG } from './SlabDrawing';

interface Props {
  result: CalculationResult | FloorCalculationResult | BuildingCalculationResult;
}

const CalculationReport: React.FC<Props> = ({ result }) => {
  const contentRef = useRef<HTMLDivElement>(null);
  
  // Type Guards
  const isBuilding = 'floors' in result;
  const isSingle = !isBuilding && !('slabs' in result);
  
  const handleExportWord = () => {
    const header = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head>
        <meta charset="utf-8">
        <title>Structural Design Note</title>
        <style>
          body { font-family: 'Times New Roman', serif; direction: ltr; }
          .header { text-align: center; margin-bottom: 20px; border-bottom: 2px solid #000; padding-bottom: 10px; }
          .title { font-size: 24pt; font-weight: bold; margin-bottom: 10px; }
          .subtitle { font-size: 16pt; font-weight: bold; margin-top: 20px; background-color: #ddd; padding: 5px; }
          .section { margin-top: 15px; margin-bottom: 10px; font-weight: bold; font-size: 14pt; background-color: #f0f0f0; padding: 5px; page-break-after: avoid; }
          .step { margin-bottom: 5px; font-size: 12pt; }
          table { width: 100%; border-collapse: collapse; margin-top: 15px; margin-bottom: 15px; }
          td, th { border: 1px solid #000; padding: 8px; text-align: center; }
          .drawing-container { text-align: center; margin: 10px 0; }
          .page-break { page-break-before: always; }
          .toc { margin-bottom: 40px; }
          .toc-title { font-size: 18pt; font-weight: bold; text-align: center; margin-bottom: 20px; }
          .toc-item { font-size: 12pt; margin-bottom: 5px; }
          a { text-decoration: none; color: black; }
          
          @page {
            mso-footer: f1;
            margin: 1in;
          }
          div.footer { mso-element: footer; id: f1; text-align: center; font-size: 10pt; }
        </style>
      </head>
      <body>
    `;
    
    let bodyContent = `
       <div class="header">
          <div class="title">Structural Design Calculation Note</div>
          <div>Project: ECP Concrete Design App</div>
          <div>Date: ${new Date().toLocaleDateString('en-GB')}</div>
       </div>
    `;

    // 1. Table of Contents (Manual HTML Index)
    if (isBuilding) {
        const bResult = result as BuildingCalculationResult;
        bodyContent += `
           <div class="toc page-break">
               <div class="toc-title">Table of Contents</div>
               <div class="toc-item"><a href="#summary">1. Building Summary</a></div>
        `;
        
        bResult.floors.forEach((floor, idx) => {
             bodyContent += `<div class="toc-item"><a href="#${floor.floorId}">${idx + 2}. ${floor.floorName}</a></div>`;
        });
        bodyContent += `</div>`; // End TOC container, Page break via class
        
        // Summary Section
        bodyContent += `
          <div id="summary">
             <div class="section">BUILDING SUMMARY</div>
             <div class="step">Total Floors: ${bResult.floors.length}</div>
             <div class="step">Total Estimated Steel Weight: <b>${bResult.totalBuildingWeight.toFixed(3)} Tons</b></div>
          </div>
          <div class="page-break"></div>
        `;
    }

    const renderItem = (name: string, res: CalculationResult) => {
             const displayName = res.details?.name ? `${name} (${res.details.name})` : name;
             let html = `<div class="section">${displayName} - ${res.type}</div>`;
             
             // Embed SVG Drawing
             if (res.details?.geo) {
                 // SMALLER DIMENSIONS FOR REPORT (350x220)
                 const svgStr = generateSlabSVG(res.type, res.details.geo, res, 'shop', 350, 220);
                 html += `<div class="drawing-container">${svgStr}</div>`;
             }

             html += `
             <table>
               <tr><td>Main Rft</td><td><b>${res.mainReinforcement}</b></td></tr>
               <tr><td>Sec Rft</td><td>${res.secondaryReinforcement}</td></tr>
               <tr><td>Ult Load</td><td>${res.wu.toFixed(2)}</td></tr>
               <tr><td>Est. Weight</td><td>${((res.steelWeight||0)*1000).toFixed(1)} kg</td></tr>
             </table>`;
             
             html += `<div class="step"><b>Design Steps:</b></div>`;
             res.report.steps.forEach(step => html += `<div class="step">${step}</div>`);
             html += `<br/>`;
             return html;
    };

    if (isBuilding) {
        const bResult = result as BuildingCalculationResult;
        bResult.floors.forEach((floor, idx) => {
            // Add ID for TOC Linking
            bodyContent += `<div id="${floor.floorId}"><div class="subtitle">FLOOR: ${floor.floorName.toUpperCase()}</div></div>`;
            
            Object.entries(floor.slabs).forEach(([id, res]) => bodyContent += renderItem(`SLAB`, res));
            if(Object.keys(floor.beams).length > 0) bodyContent += `<div class="section">BEAMS - ${floor.floorName}</div>`;
            Object.entries(floor.beams).forEach(([id, res]) => bodyContent += renderItem(`BEAM`, res));
            if(Object.keys(floor.columns).length > 0) bodyContent += `<div class="section">COLUMNS - ${floor.floorName}</div>`;
            Object.entries(floor.columns).forEach(([id, res]) => bodyContent += renderItem(`COLUMN`, res));
            
            if (idx < bResult.floors.length - 1) bodyContent += `<div class="page-break"></div>`;
        });

    } else if (!isSingle) {
        // Floor Level Logic
        const pResult = result as FloorCalculationResult;
        Object.entries(pResult.slabs).forEach(([id, res]) => bodyContent += renderItem(`SLAB`, res));
        Object.entries(pResult.beams).forEach(([id, res]) => bodyContent += renderItem(`BEAM`, res));
        Object.entries(pResult.columns).forEach(([id, res]) => bodyContent += renderItem(`COLUMN`, res));
    } else {
        // Single Item
        const sResult = result as CalculationResult;
        if (sResult.details?.geo) {
             const svgStr = generateSlabSVG(sResult.type, sResult.details.geo, sResult, 'shop', 400, 250);
             bodyContent += `<div class="drawing-container">${svgStr}</div>`;
        }
        sResult.report.steps.forEach(step => bodyContent += `<div class="step">${step}</div>`);
    }

    // Add Footer definition (Page Numbers)
    const footer = `
       <div style='mso-element:footer' id=f1>
           <p class=MsoFooter align=center>
               Page <span style='mso-field-code:" PAGE "'></span> of <span style='mso-field-code:" NUMPAGES "'></span>
           </p>
       </div>
       </body></html>
    `;
    
    const fullHtml = header + bodyContent + footer;

    const blob = new Blob(['\ufeff', fullHtml], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Design_Report_${new Date().getTime()}.doc`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderSingle = (res: CalculationResult, titlePrefix: string = "") => {
      const displayName = res.details?.name ? `${titlePrefix} ${res.details.name}` : titlePrefix;
      return (
          <div className="space-y-4 mb-8 border-b pb-6 break-inside-avoid">
             <h2 className="text-xl font-bold text-gray-800 border-l-4 border-blue-600 pl-4">{displayName}</h2>
             {res.details?.geo && (
                 <div className="my-4 border rounded-lg bg-gray-50 p-2 flex justify-center">
                     {/* Smaller fixed width for Screen Report consistency */}
                     <SlabDrawing type={res.type} geo={res.details.geo} result={res} forceViewMode="shop" width={350} height={220} />
                 </div>
             )}
             <div className="pl-2">
                 {res.report.steps.map((step, idx) => {
                     const isHeader = step.startsWith('===');
                     return (
                       <div key={idx} className={`${isHeader ? 'mt-4 mb-1 font-bold text-blue-800' : 'ml-4 text-xs text-gray-700'}`}>
                           {step.replace(/===/g, '')}
                       </div>
                     );
                 })}
             </div>
          </div>
      );
  };

  const renderFloor = (floor: FloorCalculationResult) => (
      <div key={floor.floorId} className="mb-16">
          <div className="sticky top-0 bg-slate-100 p-4 border-b border-slate-300 z-10 shadow-sm">
             <h2 className="text-3xl font-bold text-slate-800">{floor.floorName}</h2>
             <p className="text-sm text-slate-600">Weight: {floor.totalSteelWeight.toFixed(3)} Tons</p>
          </div>
          <div className="p-4">
              {Object.keys(floor.slabs).length > 0 && <h3 className="font-bold text-lg mt-4 mb-2 bg-gray-200 p-2 rounded">SLABS</h3>}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {Object.values(floor.slabs).map((r, i) => <div key={i}>{renderSingle(r, "Slab")}</div>)}
              </div>

              {Object.keys(floor.beams).length > 0 && <h3 className="font-bold text-lg mt-8 mb-2 bg-gray-200 p-2 rounded">BEAMS</h3>}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {Object.values(floor.beams).map((r, i) => <div key={i}>{renderSingle(r, "Beam")}</div>)}
              </div>

              {Object.keys(floor.columns).length > 0 && <h3 className="font-bold text-lg mt-8 mb-2 bg-gray-200 p-2 rounded">COLUMNS</h3>}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {Object.values(floor.columns).map((r, i) => <div key={i}>{renderSingle(r, "Column")}</div>)}
              </div>
          </div>
      </div>
  );

  return (
    <div className="bg-white p-8 rounded-xl shadow-lg border border-gray-200 text-left font-mono text-sm leading-relaxed min-h-screen" dir="ltr">
      <div className="border-b pb-4 mb-6 flex justify-between items-center sticky top-0 bg-white z-20">
        <div>
           <h2 className="text-3xl font-bold text-gray-800">Design Calculation Note</h2>
           <p className="text-gray-500">ECP 203 Structural Analysis Report</p>
        </div>
        <button onClick={handleExportWord} className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-lg shadow transition-colors font-bold">
          <Download className="w-5 h-5" />
          Download Word Report
        </button>
      </div>

      <div ref={contentRef} className="space-y-2">
         {isBuilding ? (
             <div>
                 <div className="mb-8 p-6 bg-blue-50 border border-blue-200 rounded-lg">
                     <h3 className="font-bold text-2xl mb-2">Building Summary</h3>
                     <p className="text-lg">Total Floors: {(result as BuildingCalculationResult).floors.length}</p>
                     <p className="text-lg">Total Steel Weight: <span className="font-bold text-2xl text-green-700">{(result as BuildingCalculationResult).totalBuildingWeight.toFixed(3)} Tons</span></p>
                 </div>
                 {(result as BuildingCalculationResult).floors.map(f => renderFloor(f))}
             </div>
         ) : isSingle ? (
             renderSingle(result as CalculationResult)
         ) : (
             renderFloor(result as FloorCalculationResult)
         )}
      </div>
    </div>
  );
};

export default CalculationReport;
