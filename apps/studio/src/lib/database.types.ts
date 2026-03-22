export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string
          user_id: string
          taste_profile: Json
          swipe_count: number
          confidence: number
          onboarding_complete: boolean
          streak_count: number
          streak_last_date: string | null
          badges: string[]
          unlocked_categories: string[]
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          taste_profile?: Json
          swipe_count?: number
          confidence?: number
          onboarding_complete?: boolean
          streak_count?: number
          streak_last_date?: string | null
          badges?: string[]
          unlocked_categories?: string[]
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          taste_profile?: Json
          swipe_count?: number
          confidence?: number
          onboarding_complete?: boolean
          streak_count?: number
          streak_last_date?: string | null
          badges?: string[]
          unlocked_categories?: string[]
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      projects: {
        Row: {
          id: string
          user_id: string
          title: string
          description: string | null
          project_type: 'interior' | 'architecture' | 'landscape' | 'product'
          cover_image_url: string | null
          wall_layout: Json | null
          floor_plan_data: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id: string
          title: string
          description?: string | null
          project_type: 'interior' | 'architecture' | 'landscape' | 'product'
          cover_image_url?: string | null
          wall_layout?: Json | null
          floor_plan_data?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          title?: string
          description?: string | null
          project_type?: 'interior' | 'architecture' | 'landscape' | 'product'
          cover_image_url?: string | null
          wall_layout?: Json | null
          floor_plan_data?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      preference_signals: {
        Row: {
          id: string
          user_id: string
          project_id: string | null
          source: 'swipe' | 'conversation' | 'reference'
          signal_type: 'style' | 'color' | 'material' | 'spatial' | 'layout' | 'furniture'
          category: string | null
          dimension: string
          value: number
          weight: number
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          project_id?: string | null
          source: 'swipe' | 'conversation' | 'reference'
          signal_type: 'style' | 'color' | 'material' | 'spatial' | 'layout' | 'furniture'
          category?: string | null
          dimension: string
          value: number
          weight?: number
          metadata?: Json
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          project_id?: string | null
          source?: 'swipe' | 'conversation' | 'reference'
          signal_type?: 'style' | 'color' | 'material' | 'spatial' | 'layout' | 'furniture'
          category?: string | null
          dimension?: string
          value?: number
          weight?: number
          metadata?: Json
          created_at?: string
        }
        Relationships: []
      }
      swipe_queue: {
        Row: {
          id: string
          user_id: string
          project_id: string | null
          image_url: string | null
          model_url: string | null
          category: string
          prompt: string | null
          style_tags: string[]
          generation_params: Json
          is_perfect_match: boolean
          status: 'pending' | 'swiped' | 'expired'
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          project_id?: string | null
          image_url?: string | null
          model_url?: string | null
          category: string
          prompt?: string | null
          style_tags?: string[]
          generation_params?: Json
          is_perfect_match?: boolean
          status?: 'pending' | 'swiped' | 'expired'
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          project_id?: string | null
          image_url?: string | null
          model_url?: string | null
          category?: string
          prompt?: string | null
          style_tags?: string[]
          generation_params?: Json
          is_perfect_match?: boolean
          status?: 'pending' | 'swiped' | 'expired'
          created_at?: string
        }
        Relationships: []
      }
      swipe_events: {
        Row: {
          id: string
          user_id: string
          project_id: string | null
          image_id: string | null
          category: string | null
          direction: 'left' | 'right'
          swipe_duration_ms: number | null
          interaction_data: Json
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          project_id?: string | null
          image_id?: string | null
          category?: string | null
          direction: 'left' | 'right'
          swipe_duration_ms?: number | null
          interaction_data?: Json
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          project_id?: string | null
          image_id?: string | null
          category?: string | null
          direction?: 'left' | 'right'
          swipe_duration_ms?: number | null
          interaction_data?: Json
          created_at?: string
        }
        Relationships: []
      }
      reference_images: {
        Row: {
          id: string
          user_id: string
          project_id: string | null
          image_url: string
          clip_embedding: number[] | null
          analysis: Json
          annotations: string[]
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          project_id?: string | null
          image_url: string
          clip_embedding?: number[] | null
          analysis?: Json
          annotations?: string[]
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          project_id?: string | null
          image_url?: string
          clip_embedding?: number[] | null
          analysis?: Json
          annotations?: string[]
          created_at?: string
        }
        Relationships: []
      }
      user_achievements: {
        Row: {
          id: string
          user_id: string
          achievement_type: string
          achievement_key: string
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          achievement_type: string
          achievement_key: string
          metadata?: Json
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          achievement_type?: string
          achievement_key?: string
          metadata?: Json
          created_at?: string
        }
        Relationships: []
      }
      project_skills: {
        Row: {
          id: string
          project_id: string
          skill_slug: string
          enabled: boolean
          config: Json
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          skill_slug: string
          enabled?: boolean
          config?: Json
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          skill_slug?: string
          enabled?: boolean
          config?: Json
          created_at?: string
        }
        Relationships: []
      }
      agent_sessions: {
        Row: {
          id: string
          project_id: string
          session_type: string | null
          status: string
          result_data: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          project_id: string
          session_type?: string | null
          status?: string
          result_data?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          session_type?: string | null
          status?: string
          result_data?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      agent_messages: {
        Row: {
          id: string
          session_id: string
          role: 'user' | 'assistant' | 'system'
          content: string
          message_type: 'text' | 'voice' | 'swipe_summary' | 'image' | 'system'
          metadata: Json
          created_at: string
        }
        Insert: {
          id?: string
          session_id: string
          role: 'user' | 'assistant' | 'system'
          content: string
          message_type?: 'text' | 'voice' | 'swipe_summary' | 'image' | 'system'
          metadata?: Json
          created_at?: string
        }
        Update: {
          id?: string
          session_id?: string
          role?: 'user' | 'assistant' | 'system'
          content?: string
          message_type?: 'text' | 'voice' | 'swipe_summary' | 'image' | 'system'
          metadata?: Json
          created_at?: string
        }
        Relationships: []
      }
      renders: {
        Row: {
          id: string
          project_id: string
          image_url: string
          category: string | null
          style: string | null
          view_type: string | null
          prompt: string | null
          floor_plan_url: string | null
          alignment_score: number | null
          created_at: string
        }
        Insert: {
          id?: string
          project_id: string
          image_url: string
          category?: string | null
          style?: string | null
          view_type?: string | null
          prompt?: string | null
          floor_plan_url?: string | null
          alignment_score?: number | null
          created_at?: string
        }
        Update: {
          id?: string
          project_id?: string
          image_url?: string
          category?: string | null
          style?: string | null
          view_type?: string | null
          prompt?: string | null
          floor_plan_url?: string | null
          alignment_score?: number | null
          created_at?: string
        }
        Relationships: []
      }
      taste_profile_history: {
        Row: {
          id: string
          user_id: string
          taste_profile: Json
          snapshot_date: string
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          taste_profile: Json
          snapshot_date: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          taste_profile?: Json
          snapshot_date?: string
          created_at?: string
        }
        Relationships: []
      }
      meshy_tasks: {
        Row: {
          id: string
          project_id: string
          meshy_task_id: string | null
          status: string
          model_url: string | null
          thumbnail_url: string | null
          input_image_url: string | null
          created_at: string
          completed_at: string | null
        }
        Insert: {
          id?: string
          project_id: string
          meshy_task_id?: string | null
          status?: string
          model_url?: string | null
          thumbnail_url?: string | null
          input_image_url?: string | null
          created_at?: string
          completed_at?: string | null
        }
        Update: {
          id?: string
          project_id?: string
          meshy_task_id?: string | null
          status?: string
          model_url?: string | null
          thumbnail_url?: string | null
          input_image_url?: string | null
          created_at?: string
          completed_at?: string | null
        }
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
  }
}
