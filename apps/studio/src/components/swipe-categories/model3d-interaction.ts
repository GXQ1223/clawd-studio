/** Interaction data recorded for 3D model cards */
export interface Model3DInteractionData {
  rotationAngles: { azimuth: number; polar: number };
  zoomLevel: number;
  interactionTimeMs: number;
  rotationCount: number;
}

/** Global ref for the current 3D card interaction data (read by SwipeStack on swipe) */
let currentInteractionData: Model3DInteractionData | null = null;

export function getModel3DInteractionData(): Model3DInteractionData | null {
  const data = currentInteractionData;
  currentInteractionData = null;
  return data;
}

export function setModel3DInteractionData(data: Model3DInteractionData): void {
  currentInteractionData = data;
}

export function clearModel3DInteractionData(): void {
  currentInteractionData = null;
}
