export interface FloorPlanExportResult {
  imageUrl: string;
  projectId: string;
  exportedAt: string;
}

export interface FloorPlanData {
  walls: Array<{
    id: string;
    start: [number, number, number];
    end: [number, number, number];
    height: number;
    thickness: number;
  }>;
  openings: Array<{
    id: string;
    wallId: string;
    type: 'door' | 'window';
    position: number;
    width: number;
    height: number;
    sillHeight: number;
  }>;
  furniture: Array<{
    id: string;
    catalogId: string;
    name: string;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
  }>;
}
