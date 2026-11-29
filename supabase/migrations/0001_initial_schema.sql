create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

do $$ begin
  create type question_category as enum ('TWK','TIU','TKP');
exception when duplicate_object then null; end $$;
do $$ begin
  create type question_status as enum ('draft','review','published','archived');
exception when duplicate_object then null; end $$;
do $$ begin
  create type exam_mode as enum ('practice','simulation');
exception when duplicate_object then null; end $$;
do $$ begin
  create type exam_status as enum ('in_progress','submitted','expired','abandoned');
exception when duplicate_object then null; end $$;
do $$ begin
  create type pdf_job_status as enum ('queued','processing','review','completed','failed');
exception when duplicate_object then null; end $$;

create table if not exists admin_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Administrator',
  role text not null default 'admin' check (role = 'admin'),
  created_at timestamptz not null default now()
);

create table if not exists participants (
  id uuid primary key default gen_random_uuid(),
  display_name text not null,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz
);

create table if not exists pdf_sources (
  id uuid primary key default gen_random_uuid(),
  original_filename text not null,
  r2_key text not null unique,
  file_size bigint not null check (file_size > 0),
  status text not null default 'uploaded',
  uploaded_by uuid references admin_profiles(user_id),
  created_at timestamptz not null default now()
);

create table if not exists pdf_processing_jobs (
  id uuid primary key default gen_random_uuid(),
  pdf_source_id uuid not null references pdf_sources(id) on delete cascade,
  status pdf_job_status not null default 'queued',
  progress integer not null default 0 check (progress between 0 and 100),
  error_message text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists questions (
  id uuid primary key default gen_random_uuid(),
  category question_category not null,
  topic text,
  question_text text not null,
  explanation text,
  tips text,
  correct_option_label text,
  status question_status not null default 'draft',
  source_pdf_id uuid references pdf_sources(id) on delete set null,
  source_page integer,
  confidence numeric(4,3) check (confidence between 0 and 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists questions_category_status_idx on questions(category,status);
create index if not exists questions_text_trgm_idx on questions using gin(question_text gin_trgm_ops);

create table if not exists question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references questions(id) on delete cascade,
  option_label text not null,
  option_text text not null,
  score integer,
  sort_order integer not null default 0,
  unique(question_id, option_label)
);

create table if not exists question_media (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references questions(id) on delete cascade,
  r2_key text not null,
  media_type text not null default 'image',
  alt_text text,
  source_page integer,
  sort_order integer not null default 0
);

create table if not exists exam_configs (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  exam_type text not null check (exam_type in ('all','TWK','TIU','TKP')),
  default_mode exam_mode not null default 'simulation',
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  total_questions integer not null check (total_questions > 0),
  is_active boolean not null default false,
  settings_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists exam_config_categories (
  id uuid primary key default gen_random_uuid(),
  exam_config_id uuid not null references exam_configs(id) on delete cascade,
  category question_category not null,
  question_count integer not null check (question_count >= 0),
  weight numeric(8,3) not null default 1,
  unique(exam_config_id, category)
);

create table if not exists exam_sessions (
  id uuid primary key default gen_random_uuid(),
  participant_id uuid not null references participants(id),
  exam_config_id uuid references exam_configs(id),
  mode exam_mode not null,
  status exam_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  expires_at timestamptz,
  duration_seconds integer not null default 0,
  recovery_token_hash text not null,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  constraint exam_sessions_mode_duration_check check (
    (mode='simulation' and duration_seconds > 0 and expires_at is not null)
    or (mode='practice' and duration_seconds=0 and expires_at is null)
  )
);

create table if not exists exam_session_questions (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references exam_sessions(id) on delete cascade,
  question_id uuid not null references questions(id),
  sequence_no integer not null,
  question_snapshot_json jsonb not null,
  option_order_json jsonb not null default '[]'::jsonb,
  unique(session_id, question_id),
  unique(session_id, sequence_no)
);

create table if not exists exam_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references exam_sessions(id) on delete cascade,
  question_id uuid not null references questions(id),
  selected_option_label text,
  answered_at timestamptz not null default now(),
  revision integer not null default 1,
  unique(session_id, question_id)
);

create table if not exists exam_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null unique references exam_sessions(id) on delete cascade,
  total_score numeric(10,2) not null default 0,
  category_scores_json jsonb not null default '{}'::jsonb,
  correct_count integer not null default 0,
  wrong_count integer not null default 0,
  unanswered_count integer not null default 0,
  duration_seconds integer not null default 0,
  result_json jsonb not null default '{}'::jsonb,
  calculated_at timestamptz not null default now()
);

-- RLS diaktifkan pada seluruh tabel. Akses service-role hanya dari backend Worker.
alter table admin_profiles enable row level security;
alter table participants enable row level security;
alter table pdf_sources enable row level security;
alter table pdf_processing_jobs enable row level security;
alter table questions enable row level security;
alter table question_options enable row level security;
alter table question_media enable row level security;
alter table exam_configs enable row level security;
alter table exam_config_categories enable row level security;
alter table exam_sessions enable row level security;
alter table exam_session_questions enable row level security;
alter table exam_answers enable row level security;
alter table exam_results enable row level security;

-- Tidak ada policy publik pada migration starter ini. Semua akses aplikasi harus melalui Worker.
-- Sebelum produksi, audit grants, policies, dan jalur akses Supabase sesuai threat model.
