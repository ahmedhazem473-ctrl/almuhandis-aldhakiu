export const STEEL_DIAMETERS = [6, 8, 10, 12, 16, 18, 20, 22, 25];

// Solid Slab Alpha/Beta lookup
export const getLoadDistributionFactors = (r: number): [number, number] => {
  if (r > 2) return [1.0, 0.0]; 
  
  // Grashoff/Marcus approx table
  const table = [
    { r: 1.0, a: 0.35, b: 0.35 },
    { r: 1.1, a: 0.40, b: 0.29 },
    { r: 1.2, a: 0.45, b: 0.25 },
    { r: 1.3, a: 0.50, b: 0.21 },
    { r: 1.4, a: 0.55, b: 0.18 },
    { r: 1.5, a: 0.60, b: 0.16 },
    { r: 1.6, a: 0.65, b: 0.13 },
    { r: 1.7, a: 0.70, b: 0.11 },
    { r: 1.8, a: 0.75, b: 0.09 },
    { r: 1.9, a: 0.80, b: 0.07 },
    { r: 2.0, a: 0.85, b: 0.06 },
  ];

  // Simple closest match
  const row = table.reduce((prev, curr) => {
    return (Math.abs(curr.r - r) < Math.abs(prev.r - r) ? curr : prev);
  });
  
  return [row.a, row.b];
};

// Flat Slab Moment Distribution Coefficients (Simplified ECP Table 6-5)
// Returns % of Mo assigned to [Column Strip Neg, Column Strip Pos, Middle Strip Neg, Middle Strip Pos]
// Assuming Interior Panel for simplicity in this MVP
export const FLAT_SLAB_COEFFS = {
  columnStrip: { neg: 0.75, pos: 0.55 },
  middleStrip: { neg: 0.25, pos: 0.45 }
};

export const BLOCK_WEIGHTS = {
  Cement: 0.4, // kN per block approx
  Foam: 0.01   // Negligible
};