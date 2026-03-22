// Shared types for Zustand stores

export type ProjectType = 'interior' | 'architecture' | 'landscape' | 'product';

export type MessageRole = 'user' | 'assistant' | 'system';

export type MessageType = 'text' | 'voice' | 'swipe_summary' | 'image' | 'system';

export interface AgentMessage {
  id: string;
  sessionId: string;
  role: MessageRole;
  content: string;
  messageType: MessageType;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export type SwipeCategory =
  | 'rendering'
  | 'floor_layout'
  | 'color_palette'
  | 'axonometric'
  | '3d_model'
  | 'movement_flow'
  | 'material'
  | 'furniture';

export interface SwipeQueueItem {
  id: string;
  userId: string;
  projectId: string | null;
  imageUrl: string;
  modelUrl: string | null;
  category: SwipeCategory;
  prompt: string;
  styleTags: string[];
  generationParams: Record<string, unknown> | null;
  isPerfectMatch: boolean;
  status: 'pending' | 'swiped' | 'expired';
  createdAt: string;
}

export interface TasteProfile {
  version: number;
  confidence: number;
  style_vector: Record<string, number>;
  color_preferences: Record<string, number>;
  material_preferences: Record<string, number>;
  spatial_preferences: Record<string, number>;
  layout_preferences: Record<string, number>;
  furniture_preferences: Record<string, number>;
  liked_clip_centroid: number[];
  disliked_clip_centroid: number[];
  category_confidence: Partial<Record<SwipeCategory, number>>;
  conversation_keywords: string[];
  reference_image_ids: string[];
}

export type SidebarTab = 'skills' | 'profile' | 'settings' | 'moodboard' | 'liked' | 'editor';

export type ToolMode = 'select' | 'wall' | 'door' | 'window' | 'furniture';

export type RenderMode = 'solid' | 'wireframe' | 'textured';

export type Unit = 'metric' | 'imperial';

export interface Wall {
  id: string;
  start: [number, number, number];
  end: [number, number, number];
  height: number;
  thickness: number;
}

export interface Opening {
  id: string;
  wallId: string;
  type: 'door' | 'window';
  position: number; // 0-1 along wall
  width: number;
  height: number;
  sillHeight: number;
}

export interface Floor {
  id: string;
  vertices: [number, number][];
  elevation: number;
}

export interface Ceiling {
  id: string;
  vertices: [number, number][];
  elevation: number;
}

export interface FurnitureItem {
  id: string;
  catalogId: string;
  name: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
}

export interface Terrain {
  type: 'flat' | 'sloped' | 'custom';
  elevation: number;
  data: Record<string, unknown> | null;
}

export interface BriefAnalysis {
  style: string;
  colorPalette: string[];
  roomType: string;
  budgetRange: string;
  keyRequirements: string[];
  executionPlan: string[];
}
