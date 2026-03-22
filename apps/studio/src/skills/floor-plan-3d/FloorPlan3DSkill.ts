import type {
  SkillPlugin,
  SkillManifest,
  SkillContext,
  SkillToolResult,
  SkillMessage,
  FloorPlanUpdatedPayload,
} from '@clawd/agent-core';
import type { FloorPlanExportResult } from './types';

// ─── Event Emitter ──────────────────────────────────────────────────────────

export interface FloorPlanEventEmitter {
  emitFloorPlanUpdated(payload: FloorPlanUpdatedPayload): Promise<void>;
}

// ─── Adapter ────────────────────────────────────────────────────────────────

interface FloorPlanAdapter {
  getFloorPlanData(projectId: string): Promise<Record<string, unknown> | null>;
  updateFloorPlanData(projectId: string, data: Record<string, unknown>): Promise<void>;
  getFloorPlanUrl(projectId: string): Promise<string | null>;
}

function createFloorPlanAdapter(supabaseUrl: string, accessToken: string): FloorPlanAdapter {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${accessToken}`,
    apikey: accessToken,
  };

  return {
    async getFloorPlanData(projectId) {
      const response = await fetch(
        `${supabaseUrl}/rest/v1/projects?id=eq.${projectId}&select=floor_plan_data`,
        { headers },
      );
      if (!response.ok) return null;
      const rows = (await response.json()) as Array<{ floor_plan_data: Record<string, unknown> | null }>;
      return rows[0]?.floor_plan_data ?? null;
    },

    async updateFloorPlanData(projectId, data) {
      await fetch(`${supabaseUrl}/rest/v1/projects?id=eq.${projectId}`, {
        method: 'PATCH',
        headers: { ...headers, Prefer: 'return=minimal' },
        body: JSON.stringify({ floor_plan_data: data }),
      });
    },

    async getFloorPlanUrl(projectId) {
      // Look for the latest floor plan render
      const response = await fetch(
        `${supabaseUrl}/rest/v1/renders?project_id=eq.${projectId}&category=eq.floor_layout&order=created_at.desc&limit=1&select=image_url`,
        { headers },
      );
      if (!response.ok) return null;
      const rows = (await response.json()) as Array<{ image_url: string }>;
      return rows[0]?.image_url ?? null;
    },
  };
}

// ─── FloorPlan3DSkill ───────────────────────────────────────────────────────

export class FloorPlan3DSkill implements SkillPlugin {
  private adapter: FloorPlanAdapter | null = null;
  private eventEmitter: FloorPlanEventEmitter | null = null;

  manifest: SkillManifest = {
    slug: 'floor-plan-3d',
    name: 'Floor Plan 3D',
    version: '1.0.0',
    description:
      'Manages 3D floor plan data. Saves and loads scene data, exports floor plans as images, and emits FLOOR_PLAN_UPDATED events when the plan changes.',
    disciplines: ['interior', 'architecture'],
    requiredSecrets: [],
    agentTools: [
      {
        name: 'get_floor_plan',
        description: 'Load the current floor plan data for a project.',
        parameters: {
          projectId: { type: 'string', description: 'Project ID' },
        },
        required: ['projectId'],
      },
      {
        name: 'save_floor_plan',
        description: 'Save floor plan data and emit FLOOR_PLAN_UPDATED event.',
        parameters: {
          projectId: { type: 'string', description: 'Project ID' },
          floorPlanData: { type: 'object', description: 'The floor plan scene data to save' },
        },
        required: ['projectId', 'floorPlanData'],
      },
      {
        name: 'export_floor_plan',
        description: 'Export the floor plan as a top-down PNG image URL.',
        parameters: {
          projectId: { type: 'string', description: 'Project ID' },
        },
        required: ['projectId'],
      },
    ],
    hooks: {},
    defaultEnabled: true,
  };

  constructor(eventEmitter?: FloorPlanEventEmitter) {
    this.eventEmitter = eventEmitter ?? null;
  }

  setEventEmitter(emitter: FloorPlanEventEmitter): void {
    this.eventEmitter = emitter;
  }

  async onLoad(context: SkillContext): Promise<void> {
    this.adapter = createFloorPlanAdapter(context.supabaseUrl, context.accessToken);
  }

  async onUnload(): Promise<void> {
    this.adapter = null;
  }

  async executeTool(
    toolName: string,
    params: Record<string, unknown>,
    context: SkillContext,
  ): Promise<SkillToolResult> {
    void context; // Required by SkillPlugin interface
    switch (toolName) {
      case 'get_floor_plan':
        return this.toolGetFloorPlan(params);
      case 'save_floor_plan':
        return this.toolSaveFloorPlan(params);
      case 'export_floor_plan':
        return this.toolExportFloorPlan(params);
      default:
        return { success: false, error: `Unknown tool: ${toolName}` };
    }
  }

  private async toolGetFloorPlan(params: Record<string, unknown>): Promise<SkillToolResult> {
    if (!this.adapter) return { success: false, error: 'Adapter not initialized' };

    const projectId = params['projectId'] as string;
    const data = await this.adapter.getFloorPlanData(projectId);

    return {
      success: true,
      data: data ?? {},
      messages: data
        ? []
        : [{ role: 'assistant', content: 'No floor plan data found for this project yet. Use the 3D editor to create one!', messageType: 'text' }],
    };
  }

  private async toolSaveFloorPlan(
    params: Record<string, unknown>,
  ): Promise<SkillToolResult> {
    if (!this.adapter) return { success: false, error: 'Adapter not initialized' };

    const projectId = params['projectId'] as string;
    const floorPlanData = params['floorPlanData'] as Record<string, unknown>;

    await this.adapter.updateFloorPlanData(projectId, floorPlanData);

    // Emit event so other skills (render-gen) can react
    if (this.eventEmitter) {
      const floorPlanUrl = (await this.adapter.getFloorPlanUrl(projectId)) ?? '';
      await this.eventEmitter.emitFloorPlanUpdated({
        projectId,
        floorPlanUrl,
      });
    }

    const messages: SkillMessage[] = [
      {
        role: 'assistant',
        content: 'Floor plan saved! Other skills have been notified of the update.',
        messageType: 'text',
      },
    ];

    return { success: true, data: { projectId }, messages };
  }

  private async toolExportFloorPlan(
    params: Record<string, unknown>,
  ): Promise<SkillToolResult> {
    if (!this.adapter) return { success: false, error: 'Adapter not initialized' };

    const projectId = params['projectId'] as string;
    const floorPlanUrl = await this.adapter.getFloorPlanUrl(projectId);

    if (!floorPlanUrl) {
      return {
        success: false,
        error: 'No exported floor plan image found. Use the Export Plan button in the editor.',
      };
    }

    const result: FloorPlanExportResult = {
      imageUrl: floorPlanUrl,
      projectId,
      exportedAt: new Date().toISOString(),
    };

    return { success: true, data: result };
  }
}
