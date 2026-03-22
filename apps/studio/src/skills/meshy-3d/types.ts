export interface MeshyTask {
  id: string;
  projectId: string;
  meshyTaskId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  modelUrl: string | null;
  thumbnailUrl: string | null;
  inputImageUrl: string;
  createdAt: string;
  completedAt: string | null;
}

export interface MeshyCreateResult {
  taskId: string;
  meshyTaskId: string;
  status: string;
}

export interface MeshyPollResult {
  taskId: string;
  status: string;
  modelUrl: string | null;
  thumbnailUrl: string | null;
  progress: number;
}
