import { describe, it, expect } from 'vitest'
import type { Database } from '../src/lib/database.types'

describe('Database types', () => {
  it('should define all required tables', () => {
    type Tables = keyof Database['public']['Tables']
    const tables: Tables[] = [
      'profiles',
      'projects',
      'preference_signals',
      'swipe_queue',
      'swipe_events',
      'reference_images',
      'user_achievements',
      'project_skills',
      'agent_sessions',
      'agent_messages',
      'renders',
      'taste_profile_history',
      'meshy_tasks',
    ]
    expect(tables).toHaveLength(13)
  })

  it('should have correct profile fields', () => {
    type ProfileRow = Database['public']['Tables']['profiles']['Row']
    const profile: ProfileRow = {
      id: 'uuid',
      user_id: 'uuid',
      taste_profile: {},
      swipe_count: 0,
      confidence: 0,
      onboarding_complete: false,
      streak_count: 0,
      streak_last_date: null,
      badges: [],
      unlocked_categories: ['rendering', 'color_palette'],
      created_at: '2026-01-01',
      updated_at: '2026-01-01',
    }
    expect(profile.unlocked_categories).toContain('rendering')
    expect(profile.unlocked_categories).toContain('color_palette')
  })

  it('should have correct swipe_queue fields with category and model_url', () => {
    type SwipeQueueRow = Database['public']['Tables']['swipe_queue']['Row']
    const item: SwipeQueueRow = {
      id: 'uuid',
      user_id: 'uuid',
      project_id: null,
      image_url: 'https://example.com/img.png',
      model_url: 'https://example.com/model.glb',
      category: 'rendering',
      prompt: 'A modern living room',
      style_tags: ['minimalist'],
      generation_params: {},
      is_perfect_match: false,
      status: 'pending',
      created_at: '2026-01-01',
    }
    expect(item.category).toBe('rendering')
    expect(item.model_url).toBeTruthy()
  })

  it('should have correct agent_messages message_type', () => {
    type MessageRow = Database['public']['Tables']['agent_messages']['Row']
    const msg: MessageRow = {
      id: 'uuid',
      session_id: 'uuid',
      role: 'user',
      content: 'Hello',
      message_type: 'voice',
      metadata: {},
      created_at: '2026-01-01',
    }
    expect(msg.message_type).toBe('voice')
  })

  it('should have correct swipe_events with interaction_data', () => {
    type SwipeEventRow = Database['public']['Tables']['swipe_events']['Row']
    const event: SwipeEventRow = {
      id: 'uuid',
      user_id: 'uuid',
      project_id: null,
      image_id: 'uuid',
      category: '3d_model',
      direction: 'right',
      swipe_duration_ms: 1200,
      interaction_data: { rotation: [0, 45, 0], zoom: 1.5 },
      created_at: '2026-01-01',
    }
    expect(event.interaction_data).toBeTruthy()
    expect(event.category).toBe('3d_model')
  })
})
