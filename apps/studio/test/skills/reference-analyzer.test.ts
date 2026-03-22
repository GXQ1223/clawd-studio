import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ReferenceAnalyzerSkill } from '../../src/skills/reference-analyzer/ReferenceAnalyzerSkill';
import type { ReferenceEventEmitter } from '../../src/skills/reference-analyzer/ReferenceAnalyzerSkill';
import type { SkillContext } from '@clawd/agent-core';
import type { ImageAnalysis, AnalyzeReferenceResult } from '../../src/skills/reference-analyzer/types';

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

function createMockAnalysis(): ImageAnalysis {
  return {
    dominant_colors: ['warm white', 'oak brown'],
    materials: ['wood', 'linen'],
    style_keywords: ['scandinavian', 'minimalist'],
    spatial_qualities: ['open plan', 'natural light'],
    furniture_style: 'mid-century modern',
    lighting_mood: 'warm and inviting',
  };
}

function createMockEventEmitter(): ReferenceEventEmitter {
  return {
    emitReferenceAnalyzed: vi.fn().mockResolvedValue(undefined),
  };
}

describe('ReferenceAnalyzerSkill', () => {
  let skill: ReferenceAnalyzerSkill;
  let emitter: ReferenceEventEmitter;

  beforeEach(() => {
    emitter = createMockEventEmitter();
    skill = new ReferenceAnalyzerSkill(emitter);
    vi.restoreAllMocks();
  });

  describe('manifest', () => {
    it('has correct slug', () => {
      expect(skill.manifest.slug).toBe('reference-analyzer');
    });

    it('supports all four disciplines', () => {
      expect(skill.manifest.disciplines).toHaveLength(4);
    });

    it('requires OPENAI_API_KEY', () => {
      expect(skill.manifest.requiredSecrets).toContain('OPENAI_API_KEY');
    });

    it('has three tools', () => {
      const names = skill.manifest.agentTools.map((t) => t.name);
      expect(names).toEqual(['analyze_reference', 'get_mood_board', 'add_annotation']);
    });
  });

  describe('lifecycle', () => {
    it('onLoad and onUnload manage adapter', async () => {
      const ctx = createMockContext();
      await skill.onLoad(ctx);
      await skill.onUnload();
      const result = await skill.executeTool('analyze_reference', { imageUrl: 'x' }, ctx);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Adapter not initialized');
    });
  });

  describe('executeTool', () => {
    it('returns error for unknown tool', async () => {
      const ctx = createMockContext();
      await skill.onLoad(ctx);
      const result = await skill.executeTool('bad', {}, ctx);
      expect(result.success).toBe(false);
    });

    it('analyze_reference processes image and emits event', async () => {
      const ctx = createMockContext();
      const mockAnalysis = createMockAnalysis();
      const mockResult: AnalyzeReferenceResult = {
        referenceImage: {
          id: 'ref-1',
          image_url: 'https://img.com/ref.jpg',
          analysis: mockAnalysis,
          annotations: [],
          created_at: '2026-01-01',
        },
        analysis: mockAnalysis,
        embeddingDimensions: 512,
      };

      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({ success: true, data: mockResult }),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool(
        'analyze_reference',
        { imageUrl: 'https://img.com/ref.jpg', projectId: 'p1' },
        ctx,
      );

      expect(result.success).toBe(true);
      expect(result.messages![0].content).toContain('Style:');
      expect(result.messages![0].content).toContain('scandinavian');
      expect(emitter.emitReferenceAnalyzed).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-1',
          referenceImageId: 'ref-1',
        }),
      );
    });

    it('analyze_reference handles API error', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
        text: () => Promise.resolve('Bad request'),
      } as Response);

      await skill.onLoad(ctx);
      await expect(
        skill.executeTool('analyze_reference', { imageUrl: 'url' }, ctx),
      ).rejects.toThrow('Failed to analyze reference image');
    });

    it('get_mood_board returns reference images', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve([
          {
            id: 'ref-1',
            user_id: 'user-1',
            project_id: 'p1',
            image_url: 'https://img.com/1.jpg',
            analysis: createMockAnalysis(),
            annotations: ['nice wood'],
            created_at: '2026-01-01',
          },
        ]),
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('get_mood_board', { projectId: 'p1' }, ctx);
      expect(result.success).toBe(true);
      const data = result.data as { images: unknown[]; count: number };
      expect(data.count).toBe(1);
    });

    it('get_mood_board returns empty on failure', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
      } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool('get_mood_board', {}, ctx);
      expect(result.success).toBe(true);
      expect((result.data as { count: number }).count).toBe(0);
    });

    it('add_annotation updates annotations', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve([{ annotations: ['existing'] }]),
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
        } as Response);

      await skill.onLoad(ctx);
      const result = await skill.executeTool(
        'add_annotation',
        { referenceImageId: 'ref-1', annotation: 'love the wood' },
        ctx,
      );
      expect(result.success).toBe(true);
      expect((result.data as { annotation: string }).annotation).toBe('love the wood');
    });

    it('add_annotation handles fetch failure on get', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
        ok: false,
      } as Response);

      await skill.onLoad(ctx);
      await expect(
        skill.executeTool('add_annotation', { referenceImageId: 'ref-1', annotation: 'x' }, ctx),
      ).rejects.toThrow('Failed to fetch reference image annotations');
    });

    it('add_annotation handles fetch failure on patch', async () => {
      const ctx = createMockContext();
      vi.spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve([{ annotations: [] }]),
        } as Response)
        .mockResolvedValueOnce({
          ok: false,
        } as Response);

      await skill.onLoad(ctx);
      await expect(
        skill.executeTool('add_annotation', { referenceImageId: 'ref-1', annotation: 'x' }, ctx),
      ).rejects.toThrow('Failed to update annotations');
    });
  });

  describe('setEventEmitter', () => {
    it('sets emitter', () => {
      const skillNoEmitter = new ReferenceAnalyzerSkill();
      skillNoEmitter.setEventEmitter(emitter);
      expect(skillNoEmitter.manifest.slug).toBe('reference-analyzer');
    });
  });
});
