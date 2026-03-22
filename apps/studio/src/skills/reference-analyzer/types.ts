export interface ImageAnalysis {
  dominant_colors: string[];
  materials: string[];
  style_keywords: string[];
  spatial_qualities: string[];
  furniture_style: string;
  lighting_mood: string;
}

export interface ReferenceImage {
  id: string;
  userId: string;
  projectId: string | null;
  imageUrl: string;
  analysis: ImageAnalysis;
  annotations: string[];
  createdAt: string;
}

export interface AnalyzeReferenceResult {
  referenceImage: {
    id: string;
    image_url: string;
    analysis: ImageAnalysis;
    annotations: string[];
    created_at: string;
  };
  analysis: ImageAnalysis;
  embeddingDimensions: number;
}
