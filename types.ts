
export enum Continuity {
  Simple = 1.0,
  OneSide = 0.87,
  TwoSides = 0.76,
}

export type SlabType = 'SolidSlab' | 'FlatSlab' | 'HollowBlock' | 'PaneledBeam' | 'Beam' | 'Stairs' | 'Footing' | 'Smell' | 'Column' | 'Cantilever' | 'Void';

export interface MaterialProps {
  fcu: number; // N/mm2
  fy: number; // N/mm2
  concreteDensity: number; // kN/m3 (usually 25)
}

export interface LoadProps {
  liveLoad: number; // kN/m2
  floorCover: number; // kN/m2
  walls?: number; // kN/m2 (specific to Flat/Paneled)
  bearingCapacity?: number; // kN/m2 (for Footings)
  wallLoad?: number; // kN/m (for Smells)
  colLoad?: number; // kN (for Footings)
}

// --- Specific Geometry Interfaces ---

export interface SolidSlabGeo {
  shortSpan: number;
  longSpan: number;
  thickness: number;
  shortContinuity: Continuity;
  longContinuity: Continuity;
}

export interface FlatSlabGeo {
  spanL1: number; // Direction 1
  spanL2: number; // Direction 2
  thickness: number;
  colWidth: number; // meters
  hasDropPanel: boolean;
  dropPanelThickness?: number;
}

export interface HollowBlockGeo {
  shortSpan: number;
  longSpan: number;
  blockHeight: number; // e.g., 20 cm
  ribWidth: number; // e.g., 10 cm
  slabThickness: number; // e.g., 5 cm
  blockType: 'Foam' | 'Cement';
  shortContinuity: Continuity;
}

export interface PaneledBeamGeo {
  shortSpan: number;
  longSpan: number;
  beamSpacing: number; // Average spacing
  beamWidth: number; // cm
  beamDepth: number; // cm
  slabThickness: number; // cm
}

export interface BeamGeo {
  span: number;
  width: number; // cm
  depth: number; // cm
  continuity: Continuity;
}

export interface ColumnGeo {
  width: number; // cm
  depth: number; // cm
  height: number; // m
}

export interface StairsGeo {
  span: number; // Horizontal projection
  rise: number; // cm (e.g. 15)
  going: number; // cm (e.g. 30)
  waist: number; // cm (slab thickness)
}

export interface FootingGeo {
  colWidth: number; // cm
  colDepth: number; // cm
  pcThickness: number; // Plain concrete thickness cm (0 if none)
  type?: 'Isolated' | 'Combined' | 'Strip' | 'Strap' | 'Raft'; // NEW
}

export interface SmellGeo {
  span: number;
  width: number; // cm
  depth: number; // cm
  bottomLevel: number; // m (just for report)
}

export interface CantileverGeo {
  length: number; // overhang
  width: number; // adjacent
  thickness: number;
}

export type GeometryUnion = SolidSlabGeo | FlatSlabGeo | HollowBlockGeo | PaneledBeamGeo | BeamGeo | StairsGeo | FootingGeo | SmellGeo | ColumnGeo | CantileverGeo;

// --- Results ---

export interface ReportDetails {
  steps: string[]; // Generic array of strings for report lines
  warnings: string[];
  name?: string;
  geo?: any;
}

export interface CalculationResult {
  type: SlabType;
  r: number; // Rectangularity or Stiffness ratio (or Aspect Ratio)
  wu: number; // Ultimate load
  mainMoment: number; // Critical moment
  secondaryMoment: number;
  mainReinforcement: string; // e.g. 5Phi10/m
  secondaryReinforcement: string; // e.g. Stirrups for beams, Y-dir for footings
  checkThickness: {
    status: boolean;
    minThickness: number;
    message: string;
  };
  steelWeight: number | null; // Total Weight in Tons
  details: any; // Flexible bag for specific calc data
  report: ReportDetails;
}

export interface FloorCalculationResult {
  floorId: string;
  floorName: string;
  slabs: Record<string, CalculationResult>;
  beams: Record<string, CalculationResult>;
  columns: Record<string, CalculationResult>;
  totalSteelWeight: number;
  steps: string[];
}

export interface BuildingCalculationResult {
  floors: FloorCalculationResult[];
  totalBuildingWeight: number;
}

// --- Full Plan Types ---

export interface GridAxis {
  id: string;
  spacing: number; // distance from previous axis in meters
}

export interface PanelConfig {
  id: string; // "x-y"
  name: string; // S1, S2...
  type: SlabType; // Only Slab types allowed really
  thickness: number;
  liveLoad: number;
  floorCover: number;
  result?: CalculationResult | null;
  colSpan?: number; // Merged width
  rowSpan?: number; // Merged height
}

export interface BeamInstance {
  id: string; // "h-y-x" (horizontal on axis y, segment x) or "v-x-y"
  name: string; // B1
  width: number;
  depth: number;
  load?: number; // Manual load override or Auto calculated
  smellLevel?: 'footing' | 'neck'; // NEW: For Foundation beams
  result?: CalculationResult | null;
}

export interface ColumnInstance {
  id: string; // "c-x-y"
  name: string; // C1
  width: number;
  depth: number;
  load?: number; // Manual load (Added Load)
  accumulatedLoad?: number; // Calculated load from floors above
  result?: CalculationResult | null;
  // NEW: Footing parameters if this node is on a foundation floor
  footingParams?: {
    type: 'Isolated' | 'Combined' | 'Strip' | 'Strap' | 'Raft'; // NEW
    qAll: number; // Bearing Capacity
    pcThickness: number;
    rcDepth?: number; // Override calculated depth
  };
}

export interface ProjectState {
  xAxes: GridAxis[]; // Vertical lines
  yAxes: GridAxis[]; // Horizontal lines
  panels: Record<string, PanelConfig>;
  beams: Record<string, BeamInstance>;
  columns: Record<string, ColumnInstance>;
  selection: { type: 'panel' | 'beam' | 'column' | null, ids: string[] };
}

export interface FloorConfig {
  id: string;
  name: string; // e.g., "Ground Floor", "1st Floor"
  height: number; // meters
  order: number; // 0 is lowest (Foundation level)
  type: 'standard' | 'foundation'; // NEW: To identify foundation levels
  project: ProjectState;
  result?: FloorCalculationResult | null;
}

export interface BuildingState {
  floors: FloorConfig[];
  activeFloorId: string;
}
