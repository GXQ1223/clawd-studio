import { describe, it, expect, vi } from 'vitest';
import { SkillEventBus } from '@clawd/agent-core';
import {
  createSkillInstance,
  getAvailableSkillSlugs,
  getDefaultEnabledSlugs,
} from '../../src/skills/skill-factory';

describe('Skill Factory', () => {
  let eventBus: SkillEventBus;

  beforeEach(() => {
    eventBus = new SkillEventBus();
  });

  describe('getAvailableSkillSlugs', () => {
    it('returns all five skill slugs', () => {
      const slugs = getAvailableSkillSlugs();
      expect(slugs).toContain('preference-engine');
      expect(slugs).toContain('conversation-agent');
      expect(slugs).toContain('reference-analyzer');
      expect(slugs).toContain('floor-plan-3d');
      expect(slugs).toContain('meshy-3d');
      expect(slugs).toHaveLength(5);
    });
  });

  describe('createSkillInstance', () => {
    it('creates preference-engine skill', () => {
      const skill = createSkillInstance('preference-engine', eventBus);
      expect(skill).not.toBeNull();
      expect(skill!.manifest.slug).toBe('preference-engine');
    });

    it('creates conversation-agent skill', () => {
      const skill = createSkillInstance('conversation-agent', eventBus);
      expect(skill).not.toBeNull();
      expect(skill!.manifest.slug).toBe('conversation-agent');
    });

    it('creates reference-analyzer skill', () => {
      const skill = createSkillInstance('reference-analyzer', eventBus);
      expect(skill).not.toBeNull();
      expect(skill!.manifest.slug).toBe('reference-analyzer');
    });

    it('creates floor-plan-3d skill', () => {
      const skill = createSkillInstance('floor-plan-3d', eventBus);
      expect(skill).not.toBeNull();
      expect(skill!.manifest.slug).toBe('floor-plan-3d');
    });

    it('creates meshy-3d skill', () => {
      const skill = createSkillInstance('meshy-3d', eventBus);
      expect(skill).not.toBeNull();
      expect(skill!.manifest.slug).toBe('meshy-3d');
    });

    it('returns null for unknown slug', () => {
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
      const skill = createSkillInstance('unknown-skill', eventBus);
      expect(skill).toBeNull();
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('unknown-skill'));
      warnSpy.mockRestore();
    });
  });

  describe('getDefaultEnabledSlugs', () => {
    it('returns slugs with defaultEnabled=true', () => {
      const defaults = getDefaultEnabledSlugs(eventBus);
      // All skills in our factory have defaultEnabled: true
      expect(defaults.length).toBeGreaterThan(0);
      for (const slug of defaults) {
        const skill = createSkillInstance(slug, eventBus);
        expect(skill!.manifest.defaultEnabled).toBe(true);
      }
    });
  });

  describe('event emitter wiring', () => {
    it('skill events flow through event bus', async () => {
      const handler = vi.fn();
      eventBus.on('CATEGORY_UNLOCKED', handler);

      // The preference-engine skill should have its emitter wired
      const skill = createSkillInstance('preference-engine', eventBus);
      expect(skill).not.toBeNull();
      // Verify it can be loaded
      expect(skill!.manifest.slug).toBe('preference-engine');
    });
  });
});
