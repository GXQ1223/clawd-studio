-- Saved designs table for "super save" swipe-up gesture
create table if not exists public.saved_designs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references public.projects(id) on delete set null,
  swipe_queue_id uuid references public.swipe_queue(id) on delete set null,
  image_url text not null,
  category text not null,
  style_tags text[] default '{}',
  prompt text default '',
  notes text default '',
  created_at timestamptz not null default now()
);

-- RLS
alter table public.saved_designs enable row level security;

create policy "Users can view their own saved designs"
  on public.saved_designs for select
  using (auth.uid() = user_id);

create policy "Users can insert their own saved designs"
  on public.saved_designs for insert
  with check (auth.uid() = user_id);

create policy "Users can delete their own saved designs"
  on public.saved_designs for delete
  using (auth.uid() = user_id);

-- Index for efficient lookup
create index idx_saved_designs_user_id on public.saved_designs(user_id);
create index idx_saved_designs_category on public.saved_designs(user_id, category);
