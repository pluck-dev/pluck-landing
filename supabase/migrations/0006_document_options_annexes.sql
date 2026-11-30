-- 견적서 안별(A안/B안) 옵션, 계약서 별첨(annexes), 승인한 안(selected_option).
-- Additive only: three new columns on public.documents + the guard trigger function
-- replaced with a superset of 0005's rules. No existing value is rewritten.
-- Idempotent: safe to paste into the SQL editor more than once.
--
-- Backfill decision: the legacy columns (items, subtotal, vat, total, payment_terms,
-- options.payment_plan) stay the single option of every existing quote. quote_options is
-- left NULL for them, which the app reads as "one option, render exactly like before".
-- Only quotes saved with two or more 안 get a quote_options array (the legacy columns then
-- mirror the first option so the list/number/totals columns keep working).

alter table public.documents add column if not exists annexes jsonb not null default '[]'::jsonb;
alter table public.documents add column if not exists quote_options jsonb;
alter table public.documents add column if not exists selected_option jsonb;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'documents_annexes_array') then
    alter table public.documents
      add constraint documents_annexes_array check (jsonb_typeof(annexes) = 'array' and jsonb_array_length(annexes) <= 20);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'documents_quote_options_array') then
    alter table public.documents
      add constraint documents_quote_options_array
      check (quote_options is null or (jsonb_typeof(quote_options) = 'array' and jsonb_array_length(quote_options) <= 8));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'documents_selected_option_object') then
    alter table public.documents
      add constraint documents_selected_option_object
      check (selected_option is null or (jsonb_typeof(selected_option) = 'object' and selected_option ? 'id'));
  end if;
end;
$$;

-- Same rules as 0005, plus:
--   * annexes and quote_options are content (frozen once the document leaves draft);
--   * selected_option can be set exactly once, in the same update that signs a sent/viewed
--     document (the client picks "B안으로 승인"), and is frozen with the signing record after.
create or replace function public.documents_guard_update()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  content_changed boolean;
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
    or new.body is distinct from old.body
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

-- The trigger itself is unchanged from 0005 (it calls the function by name); re-create it
-- anyway so this file also works on a database where 0005's trigger was dropped.
drop trigger if exists documents_guard_update on public.documents;
create trigger documents_guard_update
  before update on public.documents
  for each row execute function public.documents_guard_update();
