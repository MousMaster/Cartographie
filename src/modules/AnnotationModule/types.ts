// ─── AnnotationModule — Local Types ───────────────────────────────────────────

export type AnnotationType = 'homme' | 'vehicule' | 'barrage';

export interface Annotation {
  id: string;
  type: AnnotationType;
  lat: number;
  lng: number;
}

export interface LinePoint {
  lat: number;
  lng: number;
}

export interface AnnotationModuleState {
  annotations: Annotation[];
  activeTool: AnnotationType | 'line' | null;
  linePoints: LinePoint[];
}
