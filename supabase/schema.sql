-- ============================================================================
-- GapFinder AI - Supabase Schema, RLS, Indexes, Triggers & FTS Search RPC
-- Paste this entire file into the Supabase SQL Editor and run once.
-- ============================================================================

-- Extensions
create extension if not exists pgcrypto;

-- ----------------------------------------------------------------------------
-- Enums
-- ----------------------------------------------------------------------------
do $$ begin
  create type public.app_role as enum ('student', 'teacher');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.material_type as enum ('syllabus', 'notes', 'past_paper');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.question_type as enum ('mcq', 'short');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.mastery_status as enum ('weak', 'medium', 'strong');
exception when duplicate_object then null; end $$;

-- ----------------------------------------------------------------------------
-- Tables
-- ----------------------------------------------------------------------------

-- 1. User Profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Student',
  exam_name text not null default 'Class 10 Biology',
  exam_date date,
  default_days integer not null default 7 check (default_days between 1 and 90),
  default_hours_per_day numeric(4,2) not null default 2.0 check (default_hours_per_day > 0 and default_hours_per_day <= 16),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Separate User Roles table (not editable by users)
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null default 'student',
  created_at timestamptz not null default now()
);

-- 3. Uploaded Study Materials
create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  type public.material_type not null,
  title text not null,
  raw_text text not null,
  created_at timestamptz not null default now()
);

-- 4. Indexed Chunks (for Retrieval)
create table if not exists public.chunks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  section_label text not null,
  page integer not null default 1,
  content text not null,
  idx integer not null default 0,
  tsv tsvector generated always as (to_tsvector('english', content)) stored,
  created_at timestamptz not null default now()
);

-- 5. Topic Hierarchy
create table if not exists public.topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  parent_id uuid references public.topics(id) on delete cascade,
  name text not null,
  exam_weight numeric(6,4) not null default 0 check (exam_weight >= 0 and exam_weight <= 1),
  order_idx integer not null default 0,
  created_at timestamptz not null default now()
);

-- 6. Past Paper Questions mapped to Topics
create table if not exists public.past_questions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  material_id uuid not null references public.materials(id) on delete cascade,
  text text not null,
  topic_id uuid references public.topics(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 7. Generated Diagnostic Question Bank
create table if not exists public.questions_bank (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  source_chunk_id uuid references public.chunks(id) on delete set null,
  type public.question_type not null,
  question text not null,
  options jsonb,
  correct_answer text not null,
  explanation text not null,
  citation_label text not null,
  difficulty text not null default 'medium' check (difficulty in ('easy', 'medium', 'hard')),
  created_at timestamptz not null default now()
);

-- 8. Diagnostic Quiz Attempts
create table if not exists public.attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  score integer not null default 0,
  total integer not null default 0
);

-- 9. Per-Question Attempt Answers
create table if not exists public.attempt_answers (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null references public.attempts(id) on delete cascade,
  question_id uuid not null references public.questions_bank(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  user_answer text not null,
  is_correct boolean not null,
  feedback text not null default ''
);

-- 10. Topic Mastery Snapshots (Gap Report)
create table if not exists public.topic_mastery (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  topic_id uuid not null references public.topics(id) on delete cascade,
  attempt_id uuid references public.attempts(id) on delete set null,
  mastery numeric(5,4) not null check (mastery >= 0 and mastery <= 1),
  status public.mastery_status not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

-- 11. Revision Plans & Diffs
create table if not exists public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  days integer not null check (days between 1 and 90),
  hours_per_day numeric(4,2) not null check (hours_per_day > 0 and hours_per_day <= 16),
  plan_json jsonb not null,
  diff_json jsonb
);

-- 12. Grounded Chat Messages (Explain This Topic)
create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- Indexes
-- ----------------------------------------------------------------------------
create index if not exists idx_materials_user_type on public.materials(user_id, type);
create index if not exists idx_chunks_user_material on public.chunks(user_id, material_id);
create index if not exists idx_chunks_tsv_gin on public.chunks using gin(tsv);
create index if not exists idx_topics_user_order on public.topics(user_id, order_idx);
create index if not exists idx_past_questions_user_topic on public.past_questions(user_id, topic_id);
create index if not exists idx_questions_bank_user_topic on public.questions_bank(user_id, topic_id);
create index if not exists idx_attempts_user_created on public.attempts(user_id, created_at desc);
create index if not exists idx_attempt_answers_attempt on public.attempt_answers(attempt_id);
create index if not exists idx_topic_mastery_user_created on public.topic_mastery(user_id, created_at desc);
create index if not exists idx_plans_user_created on public.plans(user_id, created_at desc);
create index if not exists idx_chat_messages_user_created on public.chat_messages(user_id, created_at asc);

-- ----------------------------------------------------------------------------
-- Security Definer Functions & Signup Triggers
-- ----------------------------------------------------------------------------

-- Check user role without allowing users to mutate user_roles
create or replace function public.get_user_role(target_user_id uuid default auth.uid())
returns public.app_role
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select role from public.user_roles where user_id = target_user_id),
    'student'::public.app_role
  );
$$;

create or replace function public.has_role(required_role public.app_role)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.get_user_role(auth.uid()) = required_role;
$$;

-- Auto-create profile and default student role on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  default_name text;
begin
  default_name := coalesce(
    nullif(trim(new.raw_user_meta_data->>'display_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'Student'
  );

  insert into public.profiles (id, display_name)
  values (new.id, default_name)
  on conflict (id) do nothing;

  insert into public.user_roles (user_id, role)
  values (new.id, 'student'::public.app_role)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep updated_at current on profiles
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ----------------------------------------------------------------------------
-- Full-Text Search RPC (scoped to auth.uid())
-- ----------------------------------------------------------------------------
create or replace function public.search_chunks(query text, k integer default 8)
returns table (
  id uuid,
  material_id uuid,
  section_label text,
  page integer,
  content text,
  idx integer,
  rank real
)
language sql
stable
security invoker
set search_path = public
as $$
  with q as (
    select websearch_to_tsquery('english', coalesce(nullif(trim(query), ''), '')) as tsq
  )
  select
    c.id,
    c.material_id,
    c.section_label,
    c.page,
    c.content,
    c.idx,
    ts_rank(c.tsv, q.tsq)::real as rank
  from public.chunks c
  cross join q
  where c.user_id = auth.uid()
    and q.tsq <> ''::tsquery
    and c.tsv @@ q.tsq
  order by rank desc, c.idx asc
  limit greatest(1, least(coalesce(k, 8), 50));
$$;

-- ----------------------------------------------------------------------------
-- Row Level Security (RLS)
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.materials enable row level security;
alter table public.chunks enable row level security;
alter table public.topics enable row level security;
alter table public.past_questions enable row level security;
alter table public.questions_bank enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_answers enable row level security;
alter table public.topic_mastery enable row level security;
alter table public.plans enable row level security;
alter table public.chat_messages enable row level security;

-- profiles
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- user_roles (read-only for own user; never editable via client RLS)
drop policy if exists "user_roles_select_own" on public.user_roles;
create policy "user_roles_select_own" on public.user_roles
  for select using (auth.uid() = user_id);

-- materials
drop policy if exists "materials_all_own" on public.materials;
create policy "materials_all_own" on public.materials
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- chunks
drop policy if exists "chunks_all_own" on public.chunks;
create policy "chunks_all_own" on public.chunks
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- topics
drop policy if exists "topics_all_own" on public.topics;
create policy "topics_all_own" on public.topics
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- past_questions
drop policy if exists "past_questions_all_own" on public.past_questions;
create policy "past_questions_all_own" on public.past_questions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- questions_bank
drop policy if exists "questions_bank_all_own" on public.questions_bank;
create policy "questions_bank_all_own" on public.questions_bank
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- attempts
drop policy if exists "attempts_all_own" on public.attempts;
create policy "attempts_all_own" on public.attempts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- attempt_answers (scoped via parent attempt ownership)
drop policy if exists "attempt_answers_all_own" on public.attempt_answers;
create policy "attempt_answers_all_own" on public.attempt_answers
  for all
  using (
    exists (
      select 1 from public.attempts a
      where a.id = attempt_answers.attempt_id
        and a.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.attempts a
      where a.id = attempt_answers.attempt_id
        and a.user_id = auth.uid()
    )
  );

-- topic_mastery
drop policy if exists "topic_mastery_all_own" on public.topic_mastery;
create policy "topic_mastery_all_own" on public.topic_mastery
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- plans
drop policy if exists "plans_all_own" on public.plans;
create policy "plans_all_own" on public.plans
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- chat_messages
drop policy if exists "chat_messages_all_own" on public.chat_messages;
create policy "chat_messages_all_own" on public.chat_messages
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
