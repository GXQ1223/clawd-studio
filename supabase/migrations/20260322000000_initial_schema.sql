-- Enable required extensions
create extension if not exists "pgvector" with schema extensions;
create extension if not exists "pg_cron" with schema extensions;

-- ============================================================
-- PROFILES
-- ============================================================
create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  taste_profile jsonb default '{}'::jsonb,
  swipe_count int default 0,
  confidence float default 0.0,
  onboarding_complete bool default false,
  streak_count int default 0,
  streak_last_date date,
  badges text[] default '{}',
  unlocked_categories text[] default '{"rendering","color_palette"}',
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.profiles enable row level security;

create policy "Users can view own profile"
  on public.profiles for select
  using (auth.uid() = user_id);

create policy "Users can insert own profile"
  on public.profiles for insert
  with check (auth.uid() = user_id);

create policy "Users can update own profile"
  on public.profiles for update
  using (auth.uid() = user_id);

-- Auto-create profile on user signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (user_id)
  values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- ============================================================
-- PROJECTS
-- ============================================================
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  project_type text not null check (project_type in ('interior', 'architecture', 'landscape', 'product')),
  cover_image_url text,
  wall_layout jsonb,
  floor_plan_data jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.projects enable row level security;

create policy "Users can view own projects"
  on public.projects for select
  using (auth.uid() = user_id);

create policy "Users can insert own projects"
  on public.projects for insert
  with check (auth.uid() = user_id);

create policy "Users can update own projects"
  on public.projects for update
  using (auth.uid() = user_id);

create policy "Users can delete own projects"
  on public.projects for delete
  using (auth.uid() = user_id);

-- ============================================================
-- PREFERENCE SIGNALS
-- ============================================================
create table public.preference_signals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  source text not null check (source in ('swipe', 'conversation', 'reference')),
  signal_type text not null check (signal_type in ('style', 'color', 'material', 'spatial', 'layout', 'furniture')),
  category text,
  dimension text not null,
  value float not null,
  weight float default 1.0,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

alter table public.preference_signals enable row level security;

create policy "Users can view own signals"
  on public.preference_signals for select
  using (auth.uid() = user_id);

create policy "Users can insert own signals"
  on public.preference_signals for insert
  with check (auth.uid() = user_id);

-- ============================================================
-- SWIPE QUEUE
-- ============================================================
create table public.swipe_queue (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  image_url text,
  model_url text,
  category text not null,
  prompt text,
  style_tags text[] default '{}',
  generation_params jsonb default '{}'::jsonb,
  is_perfect_match bool default false,
  status text default 'pending' check (status in ('pending', 'swiped', 'expired')),
  created_at timestamptz default now()
);

alter table public.swipe_queue enable row level security;

create policy "Users can view own swipe queue"
  on public.swipe_queue for select
  using (auth.uid() = user_id);

create policy "Users can insert own swipe queue"
  on public.swipe_queue for insert
  with check (auth.uid() = user_id);

create policy "Users can update own swipe queue"
  on public.swipe_queue for update
  using (auth.uid() = user_id);

-- ============================================================
-- SWIPE EVENTS
-- ============================================================
create table public.swipe_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  image_id uuid references public.swipe_queue(id) on delete set null,
  category text,
  direction text not null check (direction in ('left', 'right')),
  swipe_duration_ms int,
  interaction_data jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

alter table public.swipe_events enable row level security;

create policy "Users can view own swipe events"
  on public.swipe_events for select
  using (auth.uid() = user_id);

create policy "Users can insert own swipe events"
  on public.swipe_events for insert
  with check (auth.uid() = user_id);

-- ============================================================
-- REFERENCE IMAGES
-- ============================================================
create table public.reference_images (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  image_url text not null,
  clip_embedding extensions.vector(512),
  analysis jsonb default '{}'::jsonb,
  annotations text[] default '{}',
  created_at timestamptz default now()
);

alter table public.reference_images enable row level security;

create policy "Users can view own reference images"
  on public.reference_images for select
  using (auth.uid() = user_id);

create policy "Users can insert own reference images"
  on public.reference_images for insert
  with check (auth.uid() = user_id);

create policy "Users can update own reference images"
  on public.reference_images for update
  using (auth.uid() = user_id);

create policy "Users can delete own reference images"
  on public.reference_images for delete
  using (auth.uid() = user_id);

-- ============================================================
-- USER ACHIEVEMENTS
-- ============================================================
create table public.user_achievements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  achievement_type text not null,
  achievement_key text not null,
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

alter table public.user_achievements enable row level security;

create policy "Users can view own achievements"
  on public.user_achievements for select
  using (auth.uid() = user_id);

create policy "Users can insert own achievements"
  on public.user_achievements for insert
  with check (auth.uid() = user_id);

-- ============================================================
-- PROJECT SKILLS
-- ============================================================
create table public.project_skills (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  skill_slug text not null,
  enabled bool default true,
  config jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  unique (project_id, skill_slug)
);

alter table public.project_skills enable row level security;

create policy "Users can view own project skills"
  on public.project_skills for select
  using (
    exists (
      select 1 from public.projects
      where projects.id = project_skills.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Users can insert own project skills"
  on public.project_skills for insert
  with check (
    exists (
      select 1 from public.projects
      where projects.id = project_skills.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Users can update own project skills"
  on public.project_skills for update
  using (
    exists (
      select 1 from public.projects
      where projects.id = project_skills.project_id
        and projects.user_id = auth.uid()
    )
  );

-- ============================================================
-- AGENT SESSIONS
-- ============================================================
create table public.agent_sessions (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  session_type text,
  status text default 'active',
  result_data jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table public.agent_sessions enable row level security;

create policy "Users can view own sessions"
  on public.agent_sessions for select
  using (
    exists (
      select 1 from public.projects
      where projects.id = agent_sessions.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Users can insert own sessions"
  on public.agent_sessions for insert
  with check (
    exists (
      select 1 from public.projects
      where projects.id = agent_sessions.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Users can update own sessions"
  on public.agent_sessions for update
  using (
    exists (
      select 1 from public.projects
      where projects.id = agent_sessions.project_id
        and projects.user_id = auth.uid()
    )
  );

-- ============================================================
-- AGENT MESSAGES
-- ============================================================
create table public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.agent_sessions(id) on delete cascade,
  role text not null check (role in ('user', 'assistant', 'system')),
  content text not null,
  message_type text default 'text' check (message_type in ('text', 'voice', 'swipe_summary', 'image', 'system')),
  metadata jsonb default '{}'::jsonb,
  created_at timestamptz default now()
);

alter table public.agent_messages enable row level security;

create policy "Users can view own messages"
  on public.agent_messages for select
  using (
    exists (
      select 1 from public.agent_sessions
      join public.projects on projects.id = agent_sessions.project_id
      where agent_sessions.id = agent_messages.session_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Users can insert own messages"
  on public.agent_messages for insert
  with check (
    exists (
      select 1 from public.agent_sessions
      join public.projects on projects.id = agent_sessions.project_id
      where agent_sessions.id = agent_messages.session_id
        and projects.user_id = auth.uid()
    )
  );

-- ============================================================
-- RENDERS
-- ============================================================
create table public.renders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  image_url text not null,
  category text,
  style text,
  view_type text,
  prompt text,
  floor_plan_url text,
  alignment_score float,
  created_at timestamptz default now()
);

alter table public.renders enable row level security;

create policy "Users can view own renders"
  on public.renders for select
  using (
    exists (
      select 1 from public.projects
      where projects.id = renders.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Users can insert own renders"
  on public.renders for insert
  with check (
    exists (
      select 1 from public.projects
      where projects.id = renders.project_id
        and projects.user_id = auth.uid()
    )
  );

-- ============================================================
-- TASTE PROFILE HISTORY
-- ============================================================
create table public.taste_profile_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  taste_profile jsonb not null,
  snapshot_date date not null,
  created_at timestamptz default now()
);

alter table public.taste_profile_history enable row level security;

create policy "Users can view own taste history"
  on public.taste_profile_history for select
  using (auth.uid() = user_id);

create policy "Users can insert own taste history"
  on public.taste_profile_history for insert
  with check (auth.uid() = user_id);

-- ============================================================
-- MESHY TASKS
-- ============================================================
create table public.meshy_tasks (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  meshy_task_id text,
  status text default 'pending',
  model_url text,
  thumbnail_url text,
  input_image_url text,
  created_at timestamptz default now(),
  completed_at timestamptz
);

alter table public.meshy_tasks enable row level security;

create policy "Users can view own meshy tasks"
  on public.meshy_tasks for select
  using (
    exists (
      select 1 from public.projects
      where projects.id = meshy_tasks.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Users can insert own meshy tasks"
  on public.meshy_tasks for insert
  with check (
    exists (
      select 1 from public.projects
      where projects.id = meshy_tasks.project_id
        and projects.user_id = auth.uid()
    )
  );

create policy "Users can update own meshy tasks"
  on public.meshy_tasks for update
  using (
    exists (
      select 1 from public.projects
      where projects.id = meshy_tasks.project_id
        and projects.user_id = auth.uid()
    )
  );

-- ============================================================
-- INDEXES
-- ============================================================
create index idx_profiles_user_id on public.profiles(user_id);
create index idx_projects_user_id on public.projects(user_id);
create index idx_preference_signals_user_id on public.preference_signals(user_id);
create index idx_preference_signals_created_at on public.preference_signals(created_at);
create index idx_swipe_queue_user_status on public.swipe_queue(user_id, status);
create index idx_swipe_queue_category on public.swipe_queue(category);
create index idx_swipe_events_user_id on public.swipe_events(user_id);
create index idx_swipe_events_created_at on public.swipe_events(created_at);
create index idx_agent_messages_session_id on public.agent_messages(session_id);
create index idx_renders_project_id on public.renders(project_id);
create index idx_taste_profile_history_user_id on public.taste_profile_history(user_id);

-- Updated_at trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger set_profiles_updated_at
  before update on public.profiles
  for each row execute procedure public.set_updated_at();

create trigger set_projects_updated_at
  before update on public.projects
  for each row execute procedure public.set_updated_at();

create trigger set_agent_sessions_updated_at
  before update on public.agent_sessions
  for each row execute procedure public.set_updated_at();
