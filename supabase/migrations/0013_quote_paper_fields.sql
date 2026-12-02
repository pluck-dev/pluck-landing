-- 0013: 견적서 기본양식 보강 (오너: "견적서 기본양식에서 빠진 게 있는지 봐줘").
-- * 공급자 업태·종목: 일반 견적서 공급자란의 표준 칸. 다른 공급자 칸처럼 발송 때
--   documents.provider 스냅샷에 들어간다(빈 값은 스냅샷·해시에 안 들어감 → 옛 문서 출력·해시 불변).
-- * quote_terms: 새 견적서의 비고(notes)에 미리 채우는 기본 견적 조건(설정에서 고침).
--   "{하자보수 기간}" 은 채울 때 설정의 하자보수 개월로 바뀐다(0개월이면 그 줄을 뺀다).
--   이미 만든 견적서는 안 바뀐다(채우기는 앱이 새 견적을 만들 때만).
-- * 예상 기간은 documents.options(jsonb)의 duration 이라 컬럼이 필요 없다.
-- Additive only (3 columns + 3 length checks) and idempotent: safe to run twice.

alter table public.document_settings
  add column if not exists business_type text not null default '',
  add column if not exists business_item text not null default '',
  add column if not exists quote_terms text not null default
'- 본 견적은 유효기간까지 유효하며, 이후에는 금액과 일정이 달라질 수 있습니다.
- 견적 금액은 부가가치세 포함 금액입니다.
- 견적 범위에 없는 기능 추가·변경은 별도로 협의합니다.
- 서버·도메인·결제대행(PG)·문자·메일 발송 등 외부 서비스의 가입비와 이용료는 고객 부담이며 견적에 포함되지 않습니다.
- 상품 사진·문구 등 콘텐츠 제작은 포함되지 않습니다.
- 검수 완료 후 {하자보수 기간}간 개발 범위 안의 결함은 무상으로 수정합니다.
- 소스코드와 저작재산권은 대금 완납 후 인도·이전됩니다.
- 세부 조건은 계약서에 따릅니다.';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'document_settings_business_type_len') then
    alter table public.document_settings
      add constraint document_settings_business_type_len check (char_length(business_type) <= 60);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'document_settings_business_item_len') then
    alter table public.document_settings
      add constraint document_settings_business_item_len check (char_length(business_item) <= 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'document_settings_quote_terms_len') then
    alter table public.document_settings
      add constraint document_settings_quote_terms_len check (char_length(quote_terms) <= 3000);
  end if;
end $$;
