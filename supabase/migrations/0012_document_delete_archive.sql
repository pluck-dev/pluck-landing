-- 0012: 견적·계약 삭제와 숨기기 (오너: "견적·계약에 삭제 기능이 없네").
-- * 서명 안 된 문서(작성 중·발송·열람·무효)는 지울 수 있다. 발송 때 복사된 공급자 도장 행
--   (document_signatures)과 문구 수정 이력(document_revisions)이 on delete restrict 라 지금까지는
--   발송한 문서를 지울 수 없었다 → 두 FK 를 cascade 로 바꾼다. 서명된 문서는 0005 의
--   documents_guard_delete 가 계속 막으므로, 서명 기록이 cascade 로 지워지는 일은 없다.
-- * document_revisions_guard_delete 는 "부모 문서가 이미 지워진 경우(cascade)"만 통과시킨다.
--   이력 행을 직접 지우는 것은 여전히 막는다.
-- * 서명된 문서는 지우지 않고 archived_at 으로 목록에서 숨긴다(내용 컬럼이 아니라 서명 후에도 바꿀 수 있음).
-- Idempotent.

alter table public.documents add column if not exists archived_at timestamptz;

do $$
declare c record;
begin
  for c in
    select conname, conrelid::regclass::text as tbl from pg_constraint
     where contype = 'f' and confrelid = 'public.documents'::regclass
       and conrelid in ('public.document_signatures'::regclass, 'public.document_revisions'::regclass)
       and confdeltype <> 'c'
  loop
    execute format('alter table %s drop constraint %I', c.tbl, c.conname);
    execute format('alter table %s add constraint %I foreign key (document_id) references public.documents (id) on delete cascade', c.tbl, c.conname);
  end loop;
end $$;

create or replace function public.document_revisions_guard_delete()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Cascade from deleting the (unsigned) document itself: the parent row is already gone.
  if not exists (select 1 from public.documents where id = old.document_id) then
    return old;
  end if;
  raise exception 'revision history cannot be deleted' using errcode = 'check_violation';
end;
$$;
