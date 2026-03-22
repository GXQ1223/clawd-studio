import type {
  SkillPlugin,
  SkillManifest,
  SkillContext,
  SkillToolResult,
  SkillMessage,
  ReferenceAnalyzedPayload,
} from '@clawd/agent-core';
import type { ImageAnalysis, ReferenceImage, AnalyzeReferenceResult } from './types';

// ─── Event Emitter Interface ────────────────────────────────────────────────

export interface ReferenceEventEmitter {
  emitReferenceAnalyzed(payload: ReferenceAnalyzedPayload): Promise<void>;
}

// ─── Supabase Adapter ──────────────────────────────────────────────────────

interface ReferenceAdapter {
  analyzeReference(imageUrl: string, projectId: string | null, annotations: string[]): Promise<AnalyzeReferenceResult>;
  getMoodBoard(userId: string, projectId: string | null): Promise<ReferenceImage[]>;
  addAnnotation(referenceImageId: string, annotation: string): Promise<void>;
}

function createReferenceAdapter(supabaseUrl: string, accessToken: string): ReferenceAdapter {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
  };

  return {
    async analyzeReference(imageUrl, projectId, annotations) {
      const response = await fetch(`${supabaseUrl}/functions/v1/analyze-reference-image`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ imageUrl, projectId: projectId ?? undefined, annotations }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`Failed to analyze reference image: ${errorBody}`);
      }

      const result = (await response.json()) as { success: boolean; data?: AnalyzeReferenceResult; error?: string };
      if (!result.success || !result.data) {
        throw new Error(result.error ?? 'Unknown error analyzing reference image');
      }

      return result.data;
    },

    async getMoodBoard(userId, projectId) {
      let url = `${supabaseUrl}/rest/v1/reference_images?user_id=eq.${userId}&order=created_at.desc`;
      if (projectId) {
        url += `&project_id=eq.${projectId}`;
      }

      const response = await fetch(url, {
        headers: {
          ...headers,
          apikey: accessToken,
        },
      });

      if (!response.ok) return [];

      const data = (await response.json()) as Array<{
        id: string;
        user_id: string;
        project_id: string | null;
        image_url: string;
        analysis: ImageAnalysis;
        annotations: string[];
        created_at: string;
      }>;

      return data.map((row) => ({
        id: row.id,
        userId: row.user_id,
        projectId: row.project_id,
        imageUrl: row.image_url,
        analysis: row.analysis,
        annotations: row.annotations,
        createdAt: row.created_at,
      }));
    },

    async addAnnotation(referenceImageId, annotation) {
      // First get current annotations
      const getResponse = await fetch(
        `${supabaseUrl}/rest/v1/reference_images?id=eq.${referenceImageId}&select=annotations`,
        {
          headers: { ...headers, apikey: accessToken },
        },
      );

      if (!getResponse.ok) {
        throw new Error('Failed to fetch reference image annotations');
      }

      const rows = (await getResponse.json()) as Array<{ annotations: string[] }>;
      const currentAnnotations = rows[0]?.annotations ?? [];
      const updatedAnnotations = [...currentAnnotations, annotation];

      const patchResponse = await fetch(
        `${supabaseUrl}/rest/v1/reference_images?id=eq.${referenceImageId}`,
        {
          method: 'PATCH',
          headers: {
            ...headers,
            apikey: accessToken,
            Prefer: 'return=minimal',
          },
          body: JSON.stringify({ annotations: updatedAnnotations }),
        },
      );

      if (!patchResponse.ok) {
        throw new Error('Failed to update annotations');
      }
    },
  };
}

// ─── Format Analysis for Chat ──────────────────────────────────────────────

function formatAnalysisMessage(analysis: ImageAnalysis): string {
  const lines: string[] = [
    "Here's what I see in your reference image:",
    '',
  ];

  if (analysis.style_keywords.length > 0) {
    lines.push(`**Style:** ${analysis.style_keywords.join(', ')}`);
  }
  if (analysis.dominant_colors.length > 0) {
    lines.push(`**Colors:** ${analysis.dominant_colors.join(', ')}`);
  }
  if (analysis.materials.length > 0) {
    lines.push(`**Materials:** ${analysis.materials.join(', ')}`);
  }
  if (analysis.spatial_qualities.length > 0) {
    lines.push(`**Spatial qualities:** ${analysis.spatial_qualities.join(', ')}`);
  }
  if (analysis.furniture_style) {
    lines.push(`**Furniture:** ${analysis.furniture_style}`);
  }
  if (analysis.lighting_mood) {
    lines.push(`**Lighting:** ${analysis.lighting_mood}`);
  }

  lines.push('');
  lines.push("I've added these insights to your taste profile. Keep sharing references — each one helps me understand your vision better!");

  return lines.join('\n');
}

// ─── ReferenceAnalyzerSkill ─────────────────────────────────────────────────

export class ReferenceAnalyzerSkill implements SkillPlugin {
  private adapter: ReferenceAdapter | null = null;
  private eventEmitter: ReferenceEventEmitter | null = null;

  manifest: SkillManifest = {
    slug: 'reference-analyzer',
    name: 'Reference Analyzer',
    version: '1.0.0',
    description:
      'Analyzes reference images uploaded via chat. Extracts design attributes (colors, materials, styles, spatial qualities) and writes preference signals. Manages the mood board of all reference images.',
    disciplines: ['interior', 'architecture', 'landscape', 'product'],
    requiredSecrets: ['OPENAI_API_KEY'],
    agentTools: [
      {
        name: 'analyze_reference',
        description:
          'Upload and analyze a reference image. Extracts design attributes and writes preference signals to the taste profile.',
        parameters: {
          imageUrl: { type: 'string', description: 'Public URL of the uploaded image' },
          projectId: { type: 'string', description: 'Project ID to associate the reference with' },
          annotations: {
            type: 'array',
            description: 'Optional annotations for the image',
            items: { type: 'string', description: 'Annotation text' },
          },
        },
        required: ['imageUrl'],
      },
      {
        name: 'get_mood_board',
        description: 'Retrieve all reference images for a project or user, forming the mood board.',
        parameters: {
          projectId: { type: 'string', description: 'Project ID to filter by (optional)' },
        },
        required: [],
      },
      {
        name: 'add_annotation',
        description: 'Add an annotation to an existing reference image.',
        parameters: {
          referenceImageId: { type: 'string', description: 'The reference image ID' },
          annotation: { type: 'string', description: 'The annotation text to add' },
        },
        required: ['referenceImageId', 'annotation'],
      },
    ],
    hooks: {},
    defaultEnabled: true,
  };

  constructor(eventEmitter?: ReferenceEventEmitter) {
    this.eventEmitter = eventEmitter ?? null;
  }

  setEventEmitter(emitter: ReferenceEventEmitter): void {
    this.eventEmitter = emitter;
  }

  async onLoad(context: SkillContext): Promise<void> {
    this.adapter = createReferenceAdapter(context.supabaseUrl, context.accessToken);
  }

  async onUnload(): Promise<void> {
    this.adapter = null;
  }

  async executeTool(
    toolName: string,
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    switch (toolName) {
      case 'analyze_reference':
        return this.toolAnalyzeReference(params, context);
      case 'get_mood_board':
        return this.toolGetMoodBoard(params, context);
      case 'add_annotation':
        return this.toolAddAnnotation(params);
      default:
        return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  // ─── Tool: analyze_reference ────────────────────────────────────────────

  private async toolAnalyzeReference(
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    if (!this.adapter) {
      return { success: false, error: 'Adapter not initialized' };
    }

    const imageUrl = params['imageUrl'] as string;
    const projectId = (params['projectId'] as string) ?? context.projectId;
    const annotations = (params['annotations'] as string[]) ?? [];

    const result = await this.adapter.analyzeReference(imageUrl, projectId, annotations);

    // Emit REFERENCE_ANALYZED event so preference-engine picks up the signals
    if (this.eventEmitter) {
      await this.eventEmitter.emitReferenceAnalyzed({
        userId: context.userId,
        projectId: projectId ?? '',
        referenceImageId: result.referenceImage.id,
        analysis: result.analysis as unknown as Record<string, unknown>,
      });
    }

    const messages: SkillMessage[] = [
      {
        role: 'assistant',
        content: formatAnalysisMessage(result.analysis),
        messageType: 'text',
      },
    ];

    return {
      success: true,
      data: result,
      messages,
    };
  }

  // ─── Tool: get_mood_board ───────────────────────────────────────────────

  private async toolGetMoodBoard(
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    if (!this.adapter) {
      return { success: false, error: 'Adapter not initialized' };
    }

    const projectId = (params['projectId'] as string) ?? context.projectId;
    const images = await this.adapter.getMoodBoard(context.userId, projectId);

    return {
      success: true,
      data: { images, count: images.length },
    };
  }

  // ─── Tool: add_annotation ──────────────────────────────────────────────

  private async toolAddAnnotation(
    params: Record<string, unknown>,
  ): Promise<SkillToolResult> {
    if (!this.adapter) {
      return { success: false, error: 'Adapter not initialized' };
    }

    const referenceImageId = params['referenceImageId'] as string;
    const annotation = params['annotation'] as string;

    await this.adapter.addAnnotation(referenceImageId, annotation);

    return {
      success: true,
      data: { referenceImageId, annotation },
    };
  }
}
