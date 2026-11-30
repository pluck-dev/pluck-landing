-- 견적서·계약서 (quotes and contracts) with e-sign audit trail.
-- Additive only: new tables, functions, triggers and one private bucket. No existing
-- table or row is altered. Idempotent: safe to paste into the SQL editor more than once.
--
-- Access model (same as 0001_crm.sql)
--   * anon: no table access. The public page /d/[token] and its sign / PDF endpoints are
--     Next.js server code that validates the token and then reads/writes with the
--     service role. There is no anon policy anywhere, so no document is reachable by
--     listing a table.
--   * authenticated: full access only when public.is_admin().
--   * Signatures are an audit trail: admins may read and insert, never update or delete.
--     A document that has been signed cannot have its content changed or be deleted
--     (trigger below); to revise it, the admin creates a new version and the old one is voided.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- document_settings: provider (PLUCK) info + defaults. Exactly one row (id = 1).
-- ---------------------------------------------------------------------------
create table if not exists public.document_settings (
  id smallint primary key default 1 check (id = 1),
  updated_at timestamptz not null default now(),
  company_name text not null default '플럭(PLUCK)',
  representative text not null default '심재형',
  email text not null default 'admin@pluck.co.kr',
  phone text not null default '010-7791-6041',
  address text not null default '',
  -- Left empty on purpose: the owner fills in the real number in /admin/documents/settings.
  business_number text not null default '',
  -- Path in the document-files bucket (provider/...png). Applied to documents on send.
  signature_path text,
  deposit_percent smallint not null default 50 check (deposit_percent between 0 and 100),
  warranty_months smallint not null default 3 check (warranty_months between 0 and 60),
  court text not null default '서울중앙지방법원',
  quote_valid_days smallint not null default 30 check (quote_valid_days between 1 and 365)
);

insert into public.document_settings (id) values (1) on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- document_counters: Q-2026-0001 / C-2026-0001, sequential per kind and year.
-- Only the numbering trigger (security definer) writes here.
-- ---------------------------------------------------------------------------
create table if not exists public.document_counters (
  kind text not null check (kind in ('quote', 'contract')),
  year smallint not null,
  last integer not null default 0,
  primary key (kind, year)
);

-- ---------------------------------------------------------------------------
-- documents
-- ---------------------------------------------------------------------------
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  kind text not null check (kind in ('quote', 'contract')),
  number text,
  version integer not null default 1 check (version >= 1),
  status text not null default 'draft' check (status in ('draft', 'sent', 'viewed', 'signed', 'void')),
  client_id uuid references public.clients (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  -- A contract made from a quote ("계약서 만들기").
  quote_id uuid references public.documents (id) on delete set null,
  -- Version chain: the new version points back, the old one points forward.
  supersedes_id uuid references public.documents (id) on delete set null,
  superseded_by uuid references public.documents (id) on delete set null,
  title text not null default '' check (char_length(title) <= 120),
  -- Recipient as printed on the document (copied from the client, frozen with the content).
  recipient_company text not null default '' check (char_length(recipient_company) <= 120),
  recipient_name text not null default '' check (char_length(recipient_name) <= 60),
  recipient_email text not null default '' check (char_length(recipient_email) <= 120),
  recipient_phone text not null default '' check (char_length(recipient_phone) <= 40),
  recipient_address text not null default '' check (char_length(recipient_address) <= 200),
  issue_date date not null default ((now() at time zone 'Asia/Seoul')::date),
  valid_until date,
  term_start date,
  term_end date,
  -- [{ name, description, qty, unit, unit_price, amount }]
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  subtotal numeric(14, 0) not null default 0 check (subtotal >= 0),
  vat numeric(14, 0) not null default 0 check (vat >= 0),
  total numeric(14, 0) not null default 0 check (total >= 0),
  currency text not null default 'KRW' check (currency = 'KRW'),
  notes text not null default '' check (char_length(notes) <= 4000),
  payment_terms text not null default '' check (char_length(payment_terms) <= 2000),
  -- Contract clauses (light markdown: "## 제1조 (목적)", paragraphs, "1." / "-" lists).
  body text not null default '' check (char_length(body) <= 60000),
  -- Contract options used by the template: { deposit_percent, warranty_months, court }.
  options jsonb not null default '{}'::jsonb,
  -- Provider info frozen when the document is sent (from document_settings).
  provider jsonb,
  -- 192-bit random, URL-safe. The only key to the public page.
  public_token text not null unique default translate(encode(extensions.gen_random_bytes(24), 'base64'), '+/', '-_'),
  view_count integer not null default 0,
  sent_at timestamptz,
  viewed_at timestamptz,
  last_viewed_at timestamptz,
  signed_at timestamptz,
  voided_at timestamptz,
  -- sha256 of the canonical content at signing + that content itself.
  content_hash text,
  signed_snapshot jsonb,
  unique (number, version),
  check (char_length(public_token) >= 22)
);

create index if not exists documents_kind_status_idx on public.documents (kind, status, created_at desc);
create index if not exists documents_client_idx on public.documents (client_id);
create index if not exists documents_quote_idx on public.documents (quote_id);

-- Number on insert (unless a new version carries the old number).
create or replace function public.documents_assign_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  y smallint;
  n integer;
begin
  if new.number is null then
    y := extract(year from coalesce(new.issue_date, (now() at time zone 'Asia/Seoul')::date));
    insert into public.document_counters (kind, year, last)
    values (new.kind, y, 1)
    on conflict (kind, year) do update set last = public.document_counters.last + 1
    returning last into n;
    new.number := (case new.kind when 'quote' then 'Q' else 'C' end) || '-' || y || '-' || lpad(n::text, 4, '0');
  end if;
  return new;
end;
$$;

revoke all on function public.documents_assign_number() from public, anon, authenticated;

drop trigger if exists documents_assign_number on public.documents;
create trigger documents_assign_number
  before insert on public.documents
  for each row execute function public.documents_assign_number();

-- Content is editable only while draft; status moves forward only; signed content is frozen.
create or replace function public.documents_guard_update()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  content_changed boolean;
begin
  content_changed :=
    new.kind is distinct from old.kind
    or new.number is distinct from old.number
    or new.version is distinct from old.version
    or new.title is distinct from old.title
    or new.recipient_company is distinct from old.recipient_company
    or new.recipient_name is distinct from old.recipient_name
    or new.recipient_email is distinct from old.recipient_email
    or new.recipient_phone is distinct from old.recipient_phone
    or new.recipient_address is distinct from old.recipient_address
    or new.issue_date is distinct from old.issue_date
    or new.valid_until is distinct from old.valid_until
    or new.term_start is distinct from old.term_start
    or new.term_end is distinct from old.term_end
    or new.items is distinct from old.items
    or new.subtotal is distinct from old.subtotal
    or new.vat is distinct from old.vat
    or new.total is distinct from old.total
    or new.currency is distinct from old.currency
    or new.notes is distinct from old.notes
    or new.payment_terms is distinct from old.payment_terms
    or new.body is distinct from old.body
    or new.options is distinct from old.options
    or new.public_token is distinct from old.public_token
    -- provider is set once, on send (draft → sent).
    or (old.status <> 'draft' and new.provider is distinct from old.provider);

  if content_changed and old.status <> 'draft' then
    raise exception 'document % is %, its content can no longer change (create a new version)', old.number, old.status
      using errcode = 'check_violation';
  end if;

  if old.status = 'void' and new.status <> 'void' then
    raise exception 'document % is void', old.number using errcode = 'check_violation';
  end if;
  if old.status = 'signed' and new.status not in ('signed', 'void') then
    raise exception 'document % is signed', old.number using errcode = 'check_violation';
  end if;
  if old.status in ('sent', 'viewed') and new.status = 'draft' then
    raise exception 'document % was already sent', old.number using errcode = 'check_violation';
  end if;
  if old.signed_at is not null and (
    new.signed_at is distinct from old.signed_at
    or new.content_hash is distinct from old.content_hash
    or new.signed_snapshot is distinct from old.signed_snapshot
  ) then
    raise exception 'document % signing record is frozen', old.number using errcode = 'check_violation';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists documents_guard_update on public.documents;
create trigger documents_guard_update
  before update on public.documents
  for each row execute function public.documents_guard_update();

-- Signed documents are evidence: never deleted (void them instead).
create or replace function public.documents_guard_delete()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.signed_at is not null then
    raise exception 'document % was signed and cannot be deleted (void it instead)', old.number
      using errcode = 'check_violation';
  end if;
  return old;
end;
$$;

drop trigger if exists documents_guard_delete on public.documents;
create trigger documents_guard_delete
  before delete on public.documents
  for each row execute function public.documents_guard_delete();

-- ---------------------------------------------------------------------------
-- document_signatures: audit trail (one row per signature).
-- ---------------------------------------------------------------------------
create table if not exists public.document_signatures (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  document_id uuid not null references public.documents (id) on delete restrict,
  role text not null check (role in ('client', 'provider')),
  signer_name text not null check (char_length(signer_name) between 1 and 60),
  signer_title text not null default '' check (char_length(signer_title) <= 120),
  -- Path in the private document-files bucket.
  image_path text not null,
  signed_at timestamptz not null default now(),
  ip text,
  user_agent text check (char_length(user_agent) <= 500),
  -- sha256 of the document content this signature was made on.
  content_hash text not null,
  unique (document_id, role)
);

create index if not exists document_signatures_document_idx on public.document_signatures (document_id);

-- ---------------------------------------------------------------------------
-- document_events: view / sign / pdf log (also the rate-limit source).
-- ---------------------------------------------------------------------------
create table if not exists public.document_events (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  document_id uuid references public.documents (id) on delete cascade,
  kind text not null check (kind in ('view', 'sign', 'sign_failed', 'pdf', 'sent', 'void', 'version')),
  ip_hash text,
  user_agent text check (char_length(user_agent) <= 500),
  detail jsonb not null default '{}'::jsonb
);

create index if not exists document_events_document_idx on public.document_events (document_id, created_at desc);
create index if not exists document_events_ip_idx on public.document_events (ip_hash, kind, created_at desc);

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['document_settings', 'documents', 'document_events']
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

alter table public.document_counters enable row level security;
revoke all on table public.document_counters from anon, authenticated;
grant select on table public.document_counters to authenticated;
drop policy if exists "crm admins read counters" on public.document_counters;
create policy "crm admins read counters" on public.document_counters
  for select to authenticated using (public.is_admin());

alter table public.document_signatures enable row level security;
revoke all on table public.document_signatures from anon, authenticated;
grant select, insert on table public.document_signatures to authenticated;
drop policy if exists "crm admins read signatures" on public.document_signatures;
create policy "crm admins read signatures" on public.document_signatures
  for select to authenticated using (public.is_admin());
drop policy if exists "crm admins insert signatures" on public.document_signatures;
create policy "crm admins insert signatures" on public.document_signatures
  for insert to authenticated with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Storage: private bucket for signature / seal images (PNG, small).
-- The server writes with the service role; admins can read.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('document-files', 'document-files', false, 1048576, array['image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "crm admins read document files" on storage.objects;
create policy "crm admins read document files" on storage.objects
  for select to authenticated
  using (bucket_id = 'document-files' and public.is_admin());
