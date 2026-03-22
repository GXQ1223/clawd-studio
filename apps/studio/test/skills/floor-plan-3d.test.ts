import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FloorPlan3DSkill } from '../../src/skills/floor-plan-3d/FloorPlan3DSkill';
import type { FloorPlanEventEmitter } from '../../src/skills/floor-plan-3d/FloorPlan3DSkill';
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

function createMockEventEmitter(): FloorPlanEventEmitter {
  return {
    emitFloorPlanUpdated: vi.fn().mockResolvedValue(undefined),
  };
}

describe('FloorPlan3DSkill', () => {
  let skill: FloorPlan3DSkill;
  let emitter: FloorPlanEventEmitter;

  beforeEach(() => {
    emitter = createMockEventEmitter();
    skill = new FloorPlan3DSkill(emitter);
    vi.restoreAllMocks();
  });

  describe('manifest', () => {
    it('has correct slug and name', () => {
      expect(skill.manifest.slug).toBe('floor-plan-3d');
      expect(skill.manifest.name).toBe('Floor Plan 3D');
    });

    it('supports interior and architecture disciplines', () => {
      expect(skill.manifest.disciplines).toContain('interior');
      expect(skill.manifest.disciplines).toContain('architecture');
    });

    it('has three tools', () => {
      expect(skill.manifest.agentTools).toHaveLength(3);
      const names = skill.manifest.agentTools.map((t) => t.name);
      expect(names).toContain('get_floor_plan');
      expect(names).toContain('save_floor_plan');
      expect(names).toContain('export_floor_plan');
    });

    it('is enabled by default', () => {
      expect(skill.manifest.defaultEnabled).toBe(true);
    });
  });

  describe('lifecycle', () => {
    it('onLoad initializes adapter', async () => {
      const ctx = createMockContext();
      await skill.onLoad(ctx);
      // Should not throw - adapter is set internally
    });

    it('onUnload clears adapter', async () => {
      const ctx = createMockContext();
      await skill.onLoad(ctx);
      await skill.onUnload();
      // After unload, tools should fail with adapter not initialized
      const result = await skill.executeTool('get_floor_plan', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Adapter not initialized');
    });
  });

  describe('executeTool', () => {
    it('returns error for unknown tool', async () => {
      const ctx = createMockContext();
      await skill.onLoad(ctx);
      const result = await skill.executeTool('unknown_tool', {}, ctx);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Unknown tool: unknown_tool');
    });

    it('get_floor_plan returns error when adapter not initialized', async () => {
      const ctx = createMockContext();
      const result = await skill.executeTool('get_floor_plan', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Adapter not initialized');
    });

    it('save_floor_plan returns error when adapter not initialized', async () => {
      const ctx = createMockContext();
      const result = await skill.executeTool(
        'save_floor_plan',
        { projectId: 'p1', floorPlanData: {} },
        ctx,
      );
      expect(result.success).toBe(false);
    });

    it('export_floor_plan returns error when adapter not initialized', async () => {
      const ctx = createMockContext();
      const result = await skill.executeTool('export_floor_plan', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(false);
    });

    it('get_floor_plan fetches data via adapter', async () => {
      const ctx = createMockContext();
      const mockFloorPlanData = { walls: [], openings: [] };
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([{ floor_plan_data: mockFloorPlanData }]),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('get_floor_plan', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(true);
      expect(result.data).toEqual(mockFloorPlanData);
    });

    it('get_floor_plan returns empty with message when no data', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([{ floor_plan_data: null }]),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('get_floor_plan', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(true);
      expect(result.data).toEqual({});
      expect(result.messages).toHaveLength(1);
      expect(result.messages![0].content).toContain('No floor plan data found');
    });

    it('save_floor_plan persists data and emits event', async () => {
      const ctx = createMockContext();
      const fetchSpy = vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce({ ok: true } as Response) // PATCH update
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve([{ image_url: 'https://example.com/plan.png' }]),
        } as Response); // GET floor plan URL

      await skill.onLoad(ctx);
      const result = await skill.executeTool(
        'save_floor_plan',
        { projectId: 'p1', floorPlanData: { walls: [] } },
        ctx,
      );

      expect(result.success).toBe(true);
      expect(result.messages![0].content).toContain('Floor plan saved');
      expect(emitter.emitFloorPlanUpdated).toHaveBeenCalledWith({
        projectId: 'p1',
        floorPlanUrl: 'https://example.com/plan.png',
      });
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });

    it('export_floor_plan returns image URL', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([{ image_url: 'https://example.com/plan.png' }]),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('export_floor_plan', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(true);
      expect((result.data as { imageUrl: string }).imageUrl).toBe('https://example.com/plan.png');
    });

    it('export_floor_plan returns error when no image found', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([]),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('export_floor_plan', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(false);
      expect(result.error).toContain('No exported floor plan image found');
    });
  });

  describe('setEventEmitter', () => {
    it('allows setting event emitter after construction', () => {
      const skillNoEmitter = new FloorPlan3DSkill();
      const newEmitter = createMockEventEmitter();
      skillNoEmitter.setEventEmitter(newEmitter);
      // Verify it's set by checking manifest (proxy for no throw)
      expect(skillNoEmitter.manifest.slug).toBe('floor-plan-3d');
    });
  });
});
