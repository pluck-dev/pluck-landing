-- 0008: document numbers become PQ26-7K3X-9M2A (견적) / PC26-7K3X-9M2A (계약) instead of
-- Q-2026-0001. Owner: "일련번호가 너무 단순해, 영어 숫자 섞어서". A sequential number also
-- told a client how many documents PLUCK had issued.
-- Shape: P + Q|C + 2-digit year + '-' + 4 + '-' + 4 chars from 23456789ABCDEFGHJKMNPQRSTUVWXYZ
-- (no 0/O/1/I/L), always at least one letter and one digit, never reused by another document.
-- New versions still carry the old number (version+1). Already sent/signed documents keep
-- their number (it is printed, hashed and known to the client); unsent drafts are renumbered.
-- document_counters stays (unused) so nothing that reads it breaks. Idempotent.

create or replace function public.documents_random_number(p_kind text, p_date date)
returns text
language plpgsql
volatile
set search_path = public
as $$
declare
  alphabet constant text := '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  bytes bytea;
  body text;
  candidate text;
  i integer;
begin
  loop
    bytes := extensions.gen_random_bytes(8);
    body := '';
    for i in 0..7 loop
      body := body || substr(alphabet, (get_byte(bytes, i) % 31) + 1, 1);
    end loop;
    continue when body !~ '[0-9]' or body !~ '[A-Z]';
    candidate := 'P' || (case p_kind when 'quote' then 'Q' else 'C' end)
      || to_char(coalesce(p_date, (now() at time zone 'Asia/Seoul')::date), 'YY')
      || '-' || substr(body, 1, 4) || '-' || substr(body, 5, 4);
    exit when not exists (select 1 from public.documents where number = candidate);
  end loop;
  return candidate;
end;
$$;

revoke all on function public.documents_random_number(text, date) from public, anon, authenticated;

create or replace function public.documents_assign_number()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.number is null then
    new.number := public.documents_random_number(new.kind, new.issue_date);
  end if;
  return new;
end;
$$;

revoke all on function public.documents_assign_number() from public, anon, authenticated;

-- Renumber unsent drafts that still have the old sequential shape (only version 1 chains
-- that were never sent: no other version shares the number).
update public.documents d
   set number = public.documents_random_number(d.kind, d.issue_date),
       updated_at = now()
 where d.status = 'draft'
   and d.number ~ '^[QC]-[0-9]{4}-[0-9]{4}$'
   and not exists (
     select 1 from public.documents o where o.number = d.number and o.id <> d.id
   );
