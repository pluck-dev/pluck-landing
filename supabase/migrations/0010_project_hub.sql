-- 0010: 프로젝트 관리 허브 (오너: "계약서가 승인되면 프로젝트관리에서 프로젝트 관리까지").
--   * 서명된 계약서 → 프로젝트 (projects.contract_id, 결제 일정 행에 출처 표시).
--   * 하자보수(검수일·기간·종료일), 인프라 메모, 유지보수 메모.
--   * 링크 목록, 갱신·만료 일정(도메인/SSL/호스팅/앱스토어…), 회의·작업 기록.
--   * 계정 보관함: 비밀번호는 앱이 AES-256-GCM 으로 암호화해서 암호문·iv·tag 만 저장
--     (키 PROJECT_VAULT_KEY 는 서버 env 에만 있음, DB 에는 절대 안 들어옴).
--     보기·복사·생성·수정·삭제는 project_credential_events 에 남는다(값은 안 남김).
-- Idempotent: safe to paste into the SQL editor more than once.
-- Note: replaces the project_payments label check (adds '선금') → the editor asks to confirm.

-- ---------------------------------------------------------------------------
-- projects: contract link + warranty + notes
-- ---------------------------------------------------------------------------
alter table public.projects
  add column if not exists contract_id uuid references public.documents (id) on delete set null,
  add column if not exists warranty_months smallint,
  add column if not exists accepted_on date,
  add column if not exists warranty_until date,
  add column if not exists infra_notes text,
  add column if not exists maintenance_notes text;

-- One project per contract (NULLs don't collide). Also the race guard when the client's
-- signature and the admin button create the project at the same moment.
create unique index if not exists projects_contract_id_key on public.projects (contract_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'projects_warranty_months_range') then
    alter table public.projects
      add constraint projects_warranty_months_range check (warranty_months is null or warranty_months between 0 and 120);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'projects_notes_len') then
    alter table public.projects
      add constraint projects_notes_len check (
        char_length(coalesce(infra_notes, '')) <= 20000 and char_length(coalesce(maintenance_notes, '')) <= 20000
      );
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- project_payments: '선금' label, note, which contract made the row
-- ---------------------------------------------------------------------------
alter table public.project_payments
  add column if not exists note text,
  add column if not exists document_id uuid references public.documents (id) on delete set null,
  -- "<contract id>:deposit" / ":balance" for rows made from a contract. Unique = no duplicates
  -- when the sync runs twice.
  add column if not exists schedule_key text;

create unique index if not exists project_payments_schedule_key_key on public.project_payments (schedule_key);

alter table public.project_payments drop constraint if exists project_payments_label_check;
alter table public.project_payments
  add constraint project_payments_label_check
  check (label in ('선금', '계약금', '중도금', '잔금', '유지보수', '기타'));

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'project_payments_note_len') then
    alter table public.project_payments
      add constraint project_payments_note_len check (char_length(coalesce(note, '')) <= 200);
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- project_links: repo / live / staging / admin / Figma / drive / analytics …
-- ---------------------------------------------------------------------------
create table if not exists public.project_links (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null default 'other' check (
    kind in ('repo', 'live', 'staging', 'admin', 'design', 'drive', 'analytics', 'docs', 'other')
  ),
  label text not null check (char_length(label) between 1 and 80),
  url text not null check (url ~ '^https?://' and char_length(url) <= 2000),
  sort integer not null default 0
);

create index if not exists project_links_project_idx on public.project_links (project_id, sort);

-- ---------------------------------------------------------------------------
-- project_renewals: domain / SSL / hosting / app store / SaaS renewal dates
-- ---------------------------------------------------------------------------
create table if not exists public.project_renewals (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null default 'other' check (
    kind in ('domain', 'ssl', 'hosting', 'app_store', 'saas', 'other')
  ),
  label text not null check (char_length(label) between 1 and 120),
  expires_on date not null,
  auto_renew boolean not null default false,
  -- Who pays / holds the account.
  owner text not null default 'client' check (owner in ('client', 'pluck')),
  notes text check (char_length(notes) <= 1000)
);

create index if not exists project_renewals_expires_idx on public.project_renewals (expires_on);
create index if not exists project_renewals_project_idx on public.project_renewals (project_id);

drop trigger if exists project_renewals_touch on public.project_renewals;
create trigger project_renewals_touch
  before update on public.project_renewals
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- project_notes: 회의·작업 기록 (timestamped log)
-- ---------------------------------------------------------------------------
create table if not exists public.project_notes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  project_id uuid not null references public.projects (id) on delete cascade,
  author text not null,
  kind text not null default 'memo' check (kind in ('meeting', 'work', 'call', 'memo')),
  happened_on date not null default ((now() at time zone 'Asia/Seoul')::date),
  body text not null check (char_length(body) between 1 and 10000)
);

create index if not exists project_notes_project_idx on public.project_notes (project_id, happened_on desc, created_at desc);

-- ---------------------------------------------------------------------------
-- project_credentials: 계정·접속 정보. The secret is app-side AES-256-GCM:
-- base64 ciphertext + 12-byte iv + 16-byte tag + key version. The shape check below makes
-- a plaintext value impossible to store by accident. login_id / url / notes are plain
-- text on purpose (searchable, shown in the list) — the UI says not to put secrets there.
-- ---------------------------------------------------------------------------
create table if not exists public.project_credentials (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  project_id uuid not null references public.projects (id) on delete cascade,
  service text not null default 'other' check (
    service in ('google', 'supabase', 'github', 'vercel', 'aws', 'domain', 'hosting', 'app_store', 'other')
  ),
  label text not null check (char_length(label) between 1 and 120),
  login_id text check (char_length(login_id) <= 320),
  url text check (url is null or (url ~ '^https?://' and char_length(url) <= 2000)),
  notes text check (char_length(notes) <= 2000),
  owner text not null default 'client' check (owner in ('client', 'pluck')),
  secret_ciphertext text,
  secret_iv text,
  secret_tag text,
  key_version smallint,
  -- coalesce: a NULL part must make the check false, not unknown (= silently passing).
  constraint project_credentials_sealed check (
    (secret_ciphertext is null and secret_iv is null and secret_tag is null and key_version is null)
    or (
      coalesce(secret_ciphertext, '') ~ '^[A-Za-z0-9+/]+={0,2}$'
      and char_length(secret_ciphertext) <= 12000
      and coalesce(secret_iv, '') ~ '^[A-Za-z0-9+/]{16}$'
      and coalesce(secret_tag, '') ~ '^[A-Za-z0-9+/]{22}==$'
      and coalesce(key_version, 0) >= 1
    )
  )
);

create index if not exists project_credentials_project_idx on public.project_credentials (project_id, created_at);

drop trigger if exists project_credentials_touch on public.project_credentials;
create trigger project_credentials_touch
  before update on public.project_credentials
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- project_credential_events: append-only audit (never the secret). No FKs on purpose:
-- the trail outlives a deleted credential or project.
-- ---------------------------------------------------------------------------
create table if not exists public.project_credential_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  credential_id uuid,
  project_id uuid not null,
  actor text not null,
  action text not null check (action in ('create', 'update', 'delete', 'reveal', 'copy')),
  detail jsonb not null default '{}'::jsonb
);

create index if not exists project_credential_events_project_idx
  on public.project_credential_events (project_id, created_at desc);

create or replace function public.project_credential_events_append_only()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'project_credential_events is append-only' using errcode = 'check_violation';
end;
$$;

drop trigger if exists project_credential_events_append_only on public.project_credential_events;
create trigger project_credential_events_append_only
  before update or delete on public.project_credential_events
  for each row execute function public.project_credential_events_append_only();

-- ---------------------------------------------------------------------------
-- RLS: same model as 0001 (anon nothing, admins everything) — except the audit table,
-- where admins may only read and append.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['project_links', 'project_renewals', 'project_notes', 'project_credentials']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated', t);
    execute format('drop policy if exists "crm admins full access" on public.%I', t);
    execute format(
      'create policy "crm admins full access" on public.%I
         for all to authenticated
         using (public.is_admin())
         with check (public.is_admin())',
      t
    );
  end loop;
end;
$$;

alter table public.project_credential_events enable row level security;
revoke all on table public.project_credential_events from anon;
revoke update, delete, truncate on table public.project_credential_events from authenticated;
grant select, insert on table public.project_credential_events to authenticated;
drop policy if exists "crm admins read credential events" on public.project_credential_events;
create policy "crm admins read credential events" on public.project_credential_events
  for select to authenticated using (public.is_admin());
drop policy if exists "crm admins append credential events" on public.project_credential_events;
create policy "crm admins append credential events" on public.project_credential_events
  for insert to authenticated with check (public.is_admin());
