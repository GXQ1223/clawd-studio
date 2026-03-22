import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Meshy3DSkill } from '../../src/skills/meshy-3d/Meshy3DSkill';
import type { MeshyEventEmitter } from '../../src/skills/meshy-3d/Meshy3DSkill';
import type { SkillContext } from '@clawd/agent-core';

function createMockContext(overrides: Partial<SkillContext> = {}): SkillContext {
  return {
    userId: 'user-1',
    projectId: 'project-1',
    sessionId: 'session-1',
    tasteProfile: null,
    activeCategory: null,
    projectType: 'interior',
    supabaseUrl: 'http://localhost:54321',
    supabaseAnonKey: 'test-key',
    accessToken: 'test-token',
    ...overrides,
  };
}

function createMockEventEmitter(): MeshyEventEmitter {
  return {
    emitModelGenerated: vi.fn().mockResolvedValue(undefined),
  };
}

describe('Meshy3DSkill', () => {
  let skill: Meshy3DSkill;
  let emitter: MeshyEventEmitter;

  beforeEach(() => {
    emitter = createMockEventEmitter();
    skill = new Meshy3DSkill(emitter);
    vi.restoreAllMocks();
  });

  describe('manifest', () => {
    it('has correct slug', () => {
      expect(skill.manifest.slug).toBe('meshy-3d');
    });

    it('supports all disciplines', () => {
      expect(skill.manifest.disciplines).toEqual(['interior', 'architecture', 'landscape', 'product']);
    });

    it('requires MESHY_API_KEY', () => {
      expect(skill.manifest.requiredSecrets).toContain('MESHY_API_KEY');
    });

    it('has three tools', () => {
      const names = skill.manifest.agentTools.map((t) => t.name);
      expect(names).toEqual(['create_3d_model', 'poll_3d_model', 'list_3d_models']);
    });
  });

  describe('lifecycle', () => {
    it('onLoad initializes adapter', async () => {
      await skill.onLoad(createMockContext());
    });

    it('onUnload clears adapter', async () => {
      const ctx = createMockContext();
      await skill.onLoad(ctx);
      await skill.onUnload();
      const result = await skill.executeTool('create_3d_model', { projectId: 'p1', imageUrl: 'url' }, ctx);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Adapter not initialized');
    });
  });

  describe('executeTool', () => {
    it('returns error for unknown tool', async () => {
      const ctx = createMockContext();
      await skill.onLoad(ctx);
      const result = await skill.executeTool('nope', {}, ctx);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Unknown tool: nope');
    });

    it('create_3d_model calls edge function', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { taskId: 'task-1', meshyTaskId: 'meshy-1', status: 'pending' },
        }),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool(
        'create_3d_model',
        { projectId: 'p1', imageUrl: 'https://img.com/test.png' },
        ctx,
      );
      expect(result.success).toBe(true);
      expect((result.data as { taskId: string }).taskId).toBe('task-1');
      expect(result.messages![0].content).toContain('Started 3D model generation');
    });

    it('create_3d_model handles API failure', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        text: () => Promise.resolve('Server error'),
      } as Response);

      await skill.onLoad(ctx);
      await expect(
        skill.executeTool('create_3d_model', { projectId: 'p1', imageUrl: 'url' }, ctx),
      ).rejects.toThrow('Failed to create Meshy task');
    });

    it('poll_3d_model returns progress for in-progress task', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { taskId: 't1', status: 'processing', modelUrl: null, thumbnailUrl: null, progress: 50 },
        }),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('poll_3d_model', { taskId: 't1' }, ctx);
      expect(result.success).toBe(true);
      expect(result.messages![0].content).toContain('50%');
    });

    it('poll_3d_model emits event on completion', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: {
            taskId: 't1',
            status: 'completed',
            modelUrl: 'https://models.com/model.glb',
            thumbnailUrl: 'thumb.png',
            progress: 100,
          },
        }),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('poll_3d_model', { taskId: 't1' }, ctx);
      expect(result.success).toBe(true);
      expect(result.messages![0].content).toContain('ready');
      expect(emitter.emitModelGenerated).toHaveBeenCalledWith({
        projectId: 'project-1',
        taskId: 't1',
        modelUrl: 'https://models.com/model.glb',
      });
    });

    it('poll_3d_model reports failure', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          success: true,
          data: { taskId: 't1', status: 'failed', modelUrl: null, thumbnailUrl: null, progress: 0 },
        }),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('poll_3d_model', { taskId: 't1' }, ctx);
      expect(result.messages![0].content).toContain('failed');
    });

    it('list_3d_models returns mapped tasks', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([
          {
            id: 'row-1',
            project_id: 'p1',
            meshy_task_id: 'meshy-1',
            status: 'completed',
            model_url: 'model.glb',
            thumbnail_url: 'thumb.png',
            input_image_url: 'input.png',
            created_at: '2026-01-01',
            completed_at: '2026-01-01',
          },
        ]),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('list_3d_models', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(true);
      const data = result.data as { tasks: unknown[]; count: number };
      expect(data.count).toBe(1);
      expect(data.tasks[0]).toEqual(
        expect.objectContaining({ id: 'row-1', meshyTaskId: 'meshy-1', modelUrl: 'model.glb' }),
      );
    });

    it('list_3d_models returns empty on fetch failure', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('list_3d_models', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(true);
      expect((result.data as { count: number }).count).toBe(0);
    });
  });

  describe('setEventEmitter', () => {
    it('allows overriding emitter', () => {
      const newEmitter = createMockEventEmitter();
      skill.setEventEmitter(newEmitter);
      expect(skill.manifest.slug).toBe('meshy-3d');
    });
  });
});
