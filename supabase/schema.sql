-- TOEIC Reading Practice: cloud progress sync schema
-- Run this once in the Supabase dashboard: SQL Editor -> New query -> paste -> Run.

create table if not exists public.progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  test_id text not null,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, test_id)
);

alter table public.progress enable row level security;

drop policy if exists "users read own progress" on public.progress;
create policy "users read own progress"
  on public.progress for select
  using (auth.uid() = user_id);

drop policy if exists "users insert own progress" on public.progress;
create policy "users insert own progress"
  on public.progress for insert
  with check (auth.uid() = user_id);

drop policy if exists "users update own progress" on public.progress;
create policy "users update own progress"
  on public.progress for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "users delete own progress" on public.progress;
create policy "users delete own progress"
  on public.progress for delete
  using (auth.uid() = user_id);
