-- 0014: 관리자 화면에서만 숨기기 (오너: "협업자가 있어서 정푸드 관련을 관리자 화면에서 잠시 숨겨줘").
-- 데이터·고객 링크(/d/[token])는 그대로 두고, 관리자 목록·대시보드에서만 빠지게 하는 표시.
-- 문서는 0012 의 archived_at 을 쓴다. Idempotent.
alter table public.projects add column if not exists hidden_at timestamptz;
alter table public.clients add column if not exists hidden_at timestamptz;
