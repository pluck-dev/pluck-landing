-- 0009: 견적서 열람 비밀번호 = 받는 회사의 사업자등록번호 10자리 (오너: "계약서는 날짜로
-- 비밀번호 하면 되지만 견적서는 고객 사업자번호로"). Stored digits-or-hyphens as typed; the
-- app strips non-digits. A quote without a 10-digit number keeps the 보낸 날짜 rule, and
-- contracts always use the date. Frozen after send like the other recipient fields
-- (separate small trigger so the 0007 guard function stays untouched). Idempotent.

alter table public.documents
  add column if not exists recipient_business_number text not null default '';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'documents_recipient_business_number_len') then
    alter table public.documents
      add constraint documents_recipient_business_number_len check (char_length(recipient_business_number) <= 20);
  end if;
end $$;

create or replace function public.documents_guard_business_number()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if old.status <> 'draft' and new.recipient_business_number is distinct from old.recipient_business_number then
    raise exception 'document % was already sent, its business number can no longer change', old.number
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.documents_guard_business_number() from public, anon, authenticated;

drop trigger if exists documents_guard_business_number on public.documents;
create trigger documents_guard_business_number
  before update on public.documents
  for each row execute function public.documents_guard_business_number();
