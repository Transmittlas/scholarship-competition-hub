-- MATCH schema v1. Follows Figure 4 of the proposal and the "Kontrak Data (Skema)" sheet.
-- Additions beyond the proposal are marked [ADDED] and need Marvel + Bayu approval (see README).

create type user_role as enum ('student', 'contributor', 'admin');
create type enrollment_status as enum ('active', 'on_leave', 'graduated');
create type opportunity_type as enum ('scholarship', 'competition');
create type listing_type as enum ('application', 'results');                       -- [ADDED] frontend distinguishes recipient announcements
create type publish_status as enum ('draft', 'published');
create type requirement_type as enum ('gpa', 'semester', 'faculty', 'enrollment', 'income', 'team_size', 'free_text');
create type saved_status as enum ('saved', 'submitted');
create type request_status as enum ('pending', 'approved', 'rejected');

-- M1 ------------------------------------------------------------------------
create table users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (email = lower(email)),
  password_hash text,                                  -- null until a contributor activates the invitation
  role user_role not null default 'student',
  email_verified_at timestamptz,
  created_at timestamptz not null default now()
);

create table sessions (
  token_hash text primary key,                         -- sha256 of the cookie value; the raw value is never stored
  user_id uuid not null references users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on sessions(user_id);

create table auth_tokens (
  token_hash text primary key,
  user_id uuid not null references users(id) on delete cascade,
  purpose text not null check (purpose in ('verify_email', 'reset_password', 'activate_contributor')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index auth_tokens_user_idx on auth_tokens(user_id, purpose);

create table contributor_requests (
  id uuid primary key default gen_random_uuid(),
  organization text not null,
  email text not null check (email = lower(email)),
  affiliation text not null,
  proof_url text not null,
  status request_status not null default 'pending',
  user_id uuid references users(id) on delete set null,
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index contributor_requests_one_pending on contributor_requests(email) where status = 'pending';

create table profiles (
  user_id uuid primary key references users(id) on delete cascade,
  full_name text,
  study_program text,
  faculty text,
  entry_year smallint check (entry_year between 2000 and 2100),
  semester smallint check (semester between 1 and 14),
  gpa_min numeric(3,2) check (gpa_min between 0 and 4),   -- GPA is stored as a range, never an exact number
  gpa_max numeric(3,2) check (gpa_max between 0 and 4),
  income_bracket text check (income_bracket in ('below-3m', '3m-5m', '5m-10m', 'above-10m')),
  enrollment enrollment_status,
  clash_window_days smallint not null default 3 check (clash_window_days between 0 and 30),
  remind_7 boolean not null default true,              -- [ADDED] reminder preferences shown in the frontend settings
  remind_3 boolean not null default true,
  remind_1 boolean not null default true,
  notes text not null default '',                      -- [ADDED] "My notes" page
  updated_at timestamptz not null default now(),
  check ((gpa_min is null) = (gpa_max is null) and (gpa_min is null or gpa_min <= gpa_max))
);

-- M2 / M8 -------------------------------------------------------------------
create table opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  type opportunity_type not null,
  listing_type listing_type not null default 'application',
  organizer text not null default '',                  -- [ADDED]
  description text not null default '',                -- [ADDED]
  poster_url text,                                     -- [ADDED]
  deadline timestamptz not null,
  source_url text,
  status publish_status not null default 'draft',
  is_team boolean not null default false,
  team_min smallint,
  team_max smallint,
  created_by uuid references users(id) on delete set null,
  confirmed_by uuid references users(id) on delete set null,
  last_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Contract #4/#13: published items always have an official source and a confirmation.
  constraint published_has_source check (status <> 'published' or (source_url is not null and btrim(source_url) <> '')),
  constraint published_is_confirmed check (status <> 'published' or (last_confirmed_at is not null and confirmed_by is not null)),
  constraint team_bounds check (not is_team or (team_min is not null and team_max is not null and team_min >= 1 and team_max >= team_min))
);
create index opportunities_status_deadline_idx on opportunities(status, deadline);

create table requirements (
  id uuid primary key default gen_random_uuid(),
  opportunity_id uuid not null references opportunities(id) on delete cascade,
  type requirement_type not null,
  value jsonb not null default '{}'::jsonb,            -- operator lives inside value: {"op": ">=", "val": 3.0} (sheet "Perlu Diputuskan" #1)
  original_text text not null default '',
  position smallint not null default 0
);
create index requirements_opportunity_idx on requirements(opportunity_id, position);

create table document_types (
  id smallserial primary key,
  slug text not null unique,                           -- [ADDED] stable key the frontend can use ("transcript", "studentCard", ...)
  name text not null unique,
  description text not null default ''
);

create table opportunity_documents (
  opportunity_id uuid not null references opportunities(id) on delete cascade,
  document_type_id smallint not null references document_types(id),
  is_required boolean not null default true,
  primary key (opportunity_id, document_type_id)
);

-- M4 / M5 -------------------------------------------------------------------
create table saved_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  opportunity_id uuid not null references opportunities(id) on delete cascade,
  status saved_status not null default 'saved',
  note text not null default '',
  team_size smallint check (team_size between 0 and 50),  -- [ADDED] frontend lets students enter their team size
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, opportunity_id)
);
create index saved_applications_opportunity_idx on saved_applications(opportunity_id);

create table student_documents (
  user_id uuid not null references users(id) on delete cascade,
  document_type_id smallint not null references document_types(id),
  is_ready boolean not null default false,             -- only a flag, never the file
  updated_at timestamptz not null default now(),
  primary key (user_id, document_type_id)
);

-- M7 ------------------------------------------------------------------------
create table reminder_log (
  id bigserial primary key,
  saved_application_id uuid not null references saved_applications(id) on delete cascade,
  days_before smallint not null check (days_before in (7, 3, 1)),
  sent_at timestamptz not null default now(),
  unique (saved_application_id, days_before)           -- idempotency: one e-mail per (item, 7/3/1)
);

create table notifications (                           -- [ADDED] "in-app notice" from the proposal
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  title text not null,
  body text not null,
  link text,
  reminder_log_id bigint unique references reminder_log(id) on delete cascade,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications(user_id, created_at desc);

-- Infrastructure --------------------------------------------------------------
-- The frontend sends an Idempotency-Key on every POST and retries on network errors / 5xx.
create table idempotency_keys (
  key text not null,
  scope text not null,                                 -- user id, or 'anon'
  request_hash text not null,
  status_code smallint not null,
  response_body jsonb,
  created_at timestamptz not null default now(),
  primary key (scope, key)
);
