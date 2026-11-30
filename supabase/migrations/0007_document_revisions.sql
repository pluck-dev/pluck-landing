-- 계약서 문구 수정 제안 → 상대 확인 (document_revisions).
-- Until the final signature, either side may propose a new clause body for a sent contract;
-- the other side accepts (applied to documents.body), rejects, or counter-proposes.
-- Amounts, items, annexes and every other column stay frozen after send (0005/0006 rules).
--
-- Additive except two constraint swaps (see the bottom of this header):
--   * documents.body_revision (count of applied revisions, 0 for every existing row);
--   * new table document_revisions (append-only history, one pending row per document);
--   * documents_guard_update replaced with a superset of 0006: a sent/viewed contract's
--     body may change only together with body_revision + 1 and only to the body_after of a
--     revision that was accepted in the same transaction; signing is refused while a
--     revision is pending;
--   * document_revision_accept(): accept + apply + provider seal row, atomically.
-- Constraint swaps (no row is rewritten):
--   * document_events kind check gains 'revision';
--   * document_signatures unique (document_id, role) → one client row per document only,
--     because each applied revision adds a provider seal row for the new content hash.
-- Existing sent/viewed/signed rows: body_revision = 0 and nothing else changes; their
-- content hash is unchanged (body_revision is not part of the hashed content).
-- Idempotent: safe to paste into the SQL editor more than once.

alter table public.documents add column if not exists body_revision integer not null default 0;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'documents_body_revision_nonneg') then
    alter table public.documents add constraint documents_body_revision_nonneg check (body_revision >= 0);
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- document_revisions
-- ---------------------------------------------------------------------------
create table if not exists public.document_revisions (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  document_id uuid not null references public.documents (id) on delete restrict,
  -- 1..n per document, assigned by the insert trigger.
  seq integer not null check (seq >= 1),
  author text not null check (author in ('client', 'provider')),
  author_name text not null default '' check (char_length(author_name) <= 60),
  body_before text not null check (char_length(body_before) <= 60000),
  body_after text not null check (char_length(body_after) <= 60000),
  memo text not null default '' check (char_length(memo) <= 1000),
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'rejected', 'withdrawn', 'superseded')),
  decided_by text check (decided_by in ('client', 'provider')),
  decided_at timestamptz,
  decision_memo text not null default '' check (char_length(decision_memo) <= 1000),
  ip_hash text,
  user_agent text check (char_length(user_agent) <= 500),
  unique (document_id, seq),
  check ((status = 'pending') = (decided_at is null)),
  check ((status = 'pending') = (decided_by is null))
);

create index if not exists document_revisions_document_idx on public.document_revisions (document_id, seq);
create unique index if not exists document_revisions_one_pending
  on public.document_revisions (document_id) where status = 'pending';

-- Insert: only on a sent/viewed contract, always pending, based on the current body.
create or replace function public.document_revisions_guard_insert()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  d public.documents;
begin
  select * into d from public.documents where id = new.document_id for update;
  if not found then
    raise exception 'document % not found', new.document_id using errcode = 'foreign_key_violation';
  end if;
  if d.kind <> 'contract' or d.status not in ('sent', 'viewed') then
    raise exception 'document % is %, its wording can no longer be revised', d.number, d.status
      using errcode = 'check_violation';
  end if;
  if new.body_before is distinct from d.body then
    raise exception 'revision of % is based on an outdated body', d.number using errcode = 'check_violation';
  end if;
  if new.status <> 'pending' or new.decided_by is not null or new.decided_at is not null then
    raise exception 'a new revision must be pending' using errcode = 'check_violation';
  end if;
  new.seq := coalesce((select max(seq) from public.document_revisions where document_id = new.document_id), 0) + 1;
  new.created_at := now();
  new.decision_memo := '';
  return new;
end;
$$;

drop trigger if exists document_revisions_guard_insert on public.document_revisions;
create trigger document_revisions_guard_insert
  before insert on public.document_revisions
  for each row execute function public.document_revisions_guard_insert();

-- Update: history is append-only. Only a pending row may be decided, once, and only its
-- status / decided_by / decided_at / decision_memo change.
create or replace function public.document_revisions_guard_update()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status <> 'pending' then
    raise exception 'revision % of document % is already %', old.seq, old.document_id, old.status
      using errcode = 'check_violation';
  end if;
  if new.id is distinct from old.id
    or new.created_at is distinct from old.created_at
    or new.document_id is distinct from old.document_id
    or new.seq is distinct from old.seq
    or new.author is distinct from old.author
    or new.author_name is distinct from old.author_name
    or new.body_before is distinct from old.body_before
    or new.body_after is distinct from old.body_after
    or new.memo is distinct from old.memo
    or new.ip_hash is distinct from old.ip_hash
    or new.user_agent is distinct from old.user_agent
  then
    raise exception 'revision % is append-only', old.seq using errcode = 'check_violation';
  end if;
  if new.status = 'pending' then
    raise exception 'revision % must be decided', old.seq using errcode = 'check_violation';
  end if;
  if new.decided_by is null then
    raise exception 'revision % needs decided_by', old.seq using errcode = 'check_violation';
  end if;
  -- Nobody accepts or rejects their own proposal (withdrawing it is fine).
  if new.status in ('accepted', 'rejected') and new.decided_by = old.author then
    raise exception 'revision % cannot be % by its author', old.seq, new.status using errcode = 'check_violation';
  end if;
  if new.status = 'withdrawn' and new.decided_by <> old.author then
    raise exception 'only the author withdraws revision %', old.seq using errcode = 'check_violation';
  end if;
  new.decided_at := now();
  new.decision_memo := coalesce(new.decision_memo, '');
  return new;
end;
$$;

drop trigger if exists document_revisions_guard_update on public.document_revisions;
create trigger document_revisions_guard_update
  before update on public.document_revisions
  for each row execute function public.document_revisions_guard_update();

create or replace function public.document_revisions_guard_delete()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'revision history cannot be deleted' using errcode = 'check_violation';
end;
$$;

drop trigger if exists document_revisions_guard_delete on public.document_revisions;
create trigger document_revisions_guard_delete
  before delete on public.document_revisions
  for each row execute function public.document_revisions_guard_delete();

-- RLS: admins read, insert and decide (the triggers above are the real rules); no delete.
-- The public page goes through the server with the service role, like signatures.
alter table public.document_revisions enable row level security;
revoke all on table public.document_revisions from anon, authenticated;
grant select, insert, update on table public.document_revisions to authenticated;
drop policy if exists "crm admins read revisions" on public.document_revisions;
create policy "crm admins read revisions" on public.document_revisions
  for select to authenticated using (public.is_admin());
drop policy if exists "crm admins insert revisions" on public.document_revisions;
create policy "crm admins insert revisions" on public.document_revisions
  for insert to authenticated with check (public.is_admin());
drop policy if exists "crm admins decide revisions" on public.document_revisions;
create policy "crm admins decide revisions" on public.document_revisions
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- documents guard: 0006 rules + revisable body for sent/viewed contracts.
-- ---------------------------------------------------------------------------
create or replace function public.documents_guard_update()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  content_changed boolean;
  body_changed boolean;
  selection_changed boolean;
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
    or new.options is distinct from old.options
    or new.annexes is distinct from old.annexes
    or new.quote_options is distinct from old.quote_options
    or new.public_token is distinct from old.public_token
    -- provider is set once, on send (draft → sent).
    or (old.status <> 'draft' and new.provider is distinct from old.provider);

  if content_changed and old.status <> 'draft' then
    raise exception 'document % is %, its content can no longer change (create a new version)', old.number, old.status
      using errcode = 'check_violation';
  end if;

  body_changed := new.body is distinct from old.body or new.body_revision is distinct from old.body_revision;
  if body_changed and old.status = 'draft' and new.body_revision is distinct from old.body_revision then
    raise exception 'document % body_revision only moves with an accepted revision', old.number
      using errcode = 'check_violation';
  end if;
  if body_changed and old.status <> 'draft' then
    -- 계약서 문구 수정: only an accepted revision, applied once, before signing.
    if not (
      old.kind = 'contract'
      and old.status in ('sent', 'viewed')
      and new.status in ('sent', 'viewed')
      and new.body_revision = old.body_revision + 1
      and exists (
        select 1 from public.document_revisions r
        where r.document_id = old.id
          and r.status = 'accepted'
          and r.body_before = old.body
          and r.body_after = new.body
          and r.decided_at = now()
      )
    ) then
      raise exception 'document % is %, its content can no longer change (create a new version)', old.number, old.status
        using errcode = 'check_violation';
    end if;
  end if;

  if new.status = 'signed' and old.status <> 'signed' and exists (
    select 1 from public.document_revisions r where r.document_id = old.id and r.status = 'pending'
  ) then
    raise exception 'document % has a pending revision; it cannot be signed yet', old.number
      using errcode = 'check_violation';
  end if;

  selection_changed := new.selected_option is distinct from old.selected_option;
  if selection_changed and old.status <> 'draft' and not (
    old.status in ('sent', 'viewed')
    and new.status = 'signed'
    and old.selected_option is null
    and old.signed_at is null
  ) then
    raise exception 'document % selected option is frozen', old.number using errcode = 'check_violation';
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
    or new.selected_option is distinct from old.selected_option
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

-- ---------------------------------------------------------------------------
-- Accept + apply in one transaction. Security invoker: admins go through RLS, the public
-- page calls it with the service role. p_content_hash = sha256 of the document with the
-- new body (computed by the app, same canonical form as signing); when given and the
-- document has a provider seal row, a fresh provider row for that hash is added (same
-- seal image), so the printed seal always belongs to the agreed wording.
-- Returns the new body_revision.
-- ---------------------------------------------------------------------------
create or replace function public.document_revision_accept(
  p_revision uuid,
  p_decided_by text,
  p_decision_memo text,
  p_content_hash text
)
returns integer
language plpgsql
set search_path = public
as $$
declare
  r public.document_revisions;
  d public.documents;
  s public.document_signatures;
  next_revision integer;
begin
  select * into r from public.document_revisions where id = p_revision for update;
  if not found or r.status <> 'pending' then
    raise exception 'revision is no longer pending' using errcode = 'check_violation';
  end if;
  select * into d from public.documents where id = r.document_id for update;
  if d.kind <> 'contract' or d.status not in ('sent', 'viewed') then
    raise exception 'document % is %, its wording can no longer be revised', d.number, d.status
      using errcode = 'check_violation';
  end if;
  if d.body is distinct from r.body_before then
    raise exception 'revision of % is based on an outdated body', d.number using errcode = 'check_violation';
  end if;

  update public.document_revisions
    set status = 'accepted', decided_by = p_decided_by, decision_memo = coalesce(p_decision_memo, '')
    where id = r.id;

  next_revision := d.body_revision + 1;
  update public.documents set body = r.body_after, body_revision = next_revision where id = d.id;

  if p_content_hash is not null then
    select * into s from public.document_signatures
      where document_id = d.id and role = 'provider'
      order by signed_at desc, created_at desc
      limit 1;
    if found then
      insert into public.document_signatures
        (document_id, role, signer_name, signer_title, image_path, signed_at, ip, user_agent, content_hash)
      values
        (d.id, 'provider', s.signer_name, s.signer_title, s.image_path, now(), null,
         'admin:revision:' || next_revision, p_content_hash);
    end if;
  end if;

  return next_revision;
end;
$$;

revoke all on function public.document_revision_accept(uuid, text, text, text) from public, anon;
grant execute on function public.document_revision_accept(uuid, text, text, text) to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Constraint swaps
-- ---------------------------------------------------------------------------

-- document_events.kind: + 'revision' (proposals and decisions; also the rate-limit source).
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.document_events'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%kind%'
      and conname <> 'document_events_kind_check_v2'
  loop
    execute format('alter table public.document_events drop constraint %I', c.conname);
  end loop;
  if not exists (select 1 from pg_constraint where conname = 'document_events_kind_check_v2') then
    alter table public.document_events add constraint document_events_kind_check_v2
      check (kind in ('view', 'sign', 'sign_failed', 'pdf', 'sent', 'void', 'version', 'revision'));
  end if;
end;
$$;

-- document_signatures: several provider rows per document (one per applied revision),
-- still exactly one client signature.
do $$
declare
  c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.document_signatures'::regclass
      and contype = 'u'
      and conkey @> array[
        (select attnum from pg_attribute where attrelid = 'public.document_signatures'::regclass and attname = 'document_id'),
        (select attnum from pg_attribute where attrelid = 'public.document_signatures'::regclass and attname = 'role')
      ]::smallint[]
  loop
    execute format('alter table public.document_signatures drop constraint %I', c.conname);
  end loop;
end;
$$;

create unique index if not exists document_signatures_one_client
  on public.document_signatures (document_id) where role = 'client';
