import type {
  SkillPlugin,
  SkillManifest,
  SkillContext,
  SkillToolResult,
  SkillMessage,
  ModelGeneratedPayload,
} from '@clawd/agent-core';
import type { MeshyTask, MeshyCreateResult, MeshyPollResult } from './types';

// ─── Event Emitter ──────────────────────────────────────────────────────────

export interface MeshyEventEmitter {
  emitModelGenerated(payload: ModelGeneratedPayload): Promise<void>;
}

// ─── Adapter ────────────────────────────────────────────────────────────────

interface MeshyAdapter {
  createTask(projectId: string, imageUrl: string): Promise<MeshyCreateResult>;
  pollTask(taskId: string): Promise<MeshyPollResult>;
  listTasks(projectId: string): Promise<MeshyTask[]>;
}

function createMeshyAdapter(supabaseUrl: string, accessToken: string): MeshyAdapter {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
  };

  return {
    async createTask(projectId, imageUrl) {
      const response = await fetch(`${supabaseUrl}/functions/v1/meshy-image-to-3d`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ projectId, imageUrl }),
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Failed to create Meshy task: ${err}`);
      }

      const result = (await response.json()) as { success: boolean; data?: MeshyCreateResult; error?: string };
      if (!result.success || !result.data) {
        throw new Error(result.error ?? 'Unknown error creating Meshy task');
      }

      return result.data;
    },

    async pollTask(taskId) {
      const response = await fetch(`${supabaseUrl}/functions/v1/meshy-poll-task`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ taskId }),
      });

      if (!response.ok) {
        const err = await response.text();
        throw new Error(`Failed to poll Meshy task: ${err}`);
      }

      const result = (await response.json()) as { success: boolean; data?: MeshyPollResult; error?: string };
      if (!result.success || !result.data) {
        throw new Error(result.error ?? 'Unknown error polling Meshy task');
      }

      return result.data;
    },

    async listTasks(projectId) {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/meshy_tasks?project_id=eq.${projectId}&order=created_at.desc`,
        {
          headers: {
            ...headers,
            apikey: accessToken,
          },
        },
      );

      if (!response.ok) return [];

      const rows = (await response.json()) as Array<{
        id: string;
        project_id: string;
        meshy_task_id: string;
        status: string;
        model_url: string | null;
        thumbnail_url: string | null;
        input_image_url: string;
        created_at: string;
        completed_at: string | null;
      }>;

      return rows.map((r) => ({
        id: r.id,
        projectId: r.project_id,
        meshyTaskId: r.meshy_task_id,
        status: r.status as MeshyTask['status'],
        modelUrl: r.model_url,
        thumbnailUrl: r.thumbnail_url,
        inputImageUrl: r.input_image_url,
        createdAt: r.created_at,
        completedAt: r.completed_at,
      }));
    },
  };
}

// ─── Meshy3DSkill ───────────────────────────────────────────────────────────

export class Meshy3DSkill implements SkillPlugin {
  private adapter: MeshyAdapter | null = null;
  private eventEmitter: MeshyEventEmitter | null = null;

  manifest: SkillManifest = {
    slug: 'meshy-3d',
    name: 'Meshy 3D Generator',
    version: '1.0.0',
    description:
      'Converts 2D design images to 3D models via the Meshy API. Creates async tasks, polls for completion, and emits MODEL_GENERATED events when done.',
    disciplines: ['interior', 'architecture', 'landscape', 'product'],
    requiredSecrets: ['MESHY_API_KEY'],
    agentTools: [
      {
        name: 'create_3d_model',
        description: 'Start converting a 2D image to a 3D model via Meshy API.',
        parameters: {
          projectId: { type: 'string', description: 'Project ID' },
          imageUrl: { type: 'string', description: 'URL of the source image to convert' },
        },
        required: ['projectId', 'imageUrl'],
      },
      {
        name: 'poll_3d_model',
        description: 'Check the status of a Meshy 3D generation task.',
        parameters: {
          taskId: { type: 'string', description: 'The meshy_tasks table row ID' },
        },
        required: ['taskId'],
      },
      {
        name: 'list_3d_models',
        description: 'List all 3D model generation tasks for a project.',
        parameters: {
          projectId: { type: 'string', description: 'Project ID' },
        },
        required: ['projectId'],
      },
    ],
    hooks: {},
    defaultEnabled: true,
  };

  constructor(eventEmitter?: MeshyEventEmitter) {
    this.eventEmitter = eventEmitter ?? null;
  }

  setEventEmitter(emitter: MeshyEventEmitter): void {
    this.eventEmitter = emitter;
  }

  async onLoad(context: SkillContext): Promise<void> {
    this.adapter = createMeshyAdapter(context.supabaseUrl, context.accessToken);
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
      case 'create_3d_model':
        return this.toolCreate3DModel(params);
      case 'poll_3d_model':
        return this.toolPoll3DModel(params, context);
      case 'list_3d_models':
        return this.toolList3DModels(params);
      default:
        return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  private async toolCreate3DModel(
    params: Record<string, unknown>,
  ): Promise<SkillToolResult> {
    if (!this.adapter) return { success: false, error: 'Adapter not initialized' };

    const projectId = params['projectId'] as string;
    const imageUrl = params['imageUrl'] as string;

    const result = await this.adapter.createTask(projectId, imageUrl);

    const messages: SkillMessage[] = [
      {
        role: 'assistant',
        content: `Started 3D model generation from your image. Task ID: ${result.taskId}. This usually takes 1-3 minutes. I'll let you know when it's ready!`,
        messageType: 'text',
      },
    ];

    return { success: true, data: result, messages };
  }

  private async toolPoll3DModel(
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    if (!this.adapter) return { success: false, error: 'Adapter not initialized' };

    const taskId = params['taskId'] as string;
    const result = await this.adapter.pollTask(taskId);

    const messages: SkillMessage[] = [];

    if (result.status === 'completed' && result.modelUrl) {
      // Emit MODEL_GENERATED event
      if (this.eventEmitter) {
        await this.eventEmitter.emitModelGenerated({
          projectId: context.projectId,
          taskId,
          modelUrl: result.modelUrl,
        });
      }

      messages.push({
        role: 'assistant',
        content: `Your 3D model is ready! You can view it in the 3D model viewer.`,
        messageType: 'text',
      });
    } else if (result.status === 'failed') {
      messages.push({
        role: 'assistant',
        content: `The 3D model generation failed. Please try again with a different image.`,
        messageType: 'text',
      });
    } else {
      messages.push({
        role: 'assistant',
        content: `3D model generation is ${result.progress}% complete. Still working on it...`,
        messageType: 'text',
      });
    }

    return { success: true, data: result, messages };
  }

  private async toolList3DModels(params: Record<string, unknown>): Promise<SkillToolResult> {
    if (!this.adapter) return { success: false, error: 'Adapter not initialized' };

    const projectId = params['projectId'] as string;
    const tasks = await this.adapter.listTasks(projectId);

    return {
      success: true,
      data: { tasks, count: tasks.length },
    };
  }
}
