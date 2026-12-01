-- 0011: 입금 계좌 + 사업자등록증·통장 사본 (오너: "계약서에는 돈 어디로 받을지도 적혀 있어야 하는데.
-- 그리고 계약서를 상대방이 열면 플럭의 사업자등록증과 통장 사본을 다운받기 하면 좋지 않을까?").
--
-- document_settings gets the payment account (copied into documents.provider at send, like the
-- other provider fields, so a sent document keeps the account it was sent with) and two storage
-- paths in the existing private document-files bucket (provider/business-cert-<ts>.<ext>,
-- provider/bankbook-<ts>.<ext>). The files themselves are NOT snapshotted: /d/<token>/files/<kind>
-- always serves the current settings file.
--
-- The bucket was PNG-only / 1MB (0005, signatures and seals). It now also takes PDF and JPEG up
-- to 5MB; the app still checks size and magic bytes before every upload (seal/signature stay
-- PNG-checked in code). Additive and idempotent: no drop of anything, safe to run twice.

alter table public.document_settings
  add column if not exists bank_name text not null default '',
  add column if not exists bank_account text not null default '',
  add column if not exists bank_holder text not null default '',
  add column if not exists business_cert_path text,
  add column if not exists bankbook_path text;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'document_settings_bank_name_len') then
    alter table public.document_settings
      add constraint document_settings_bank_name_len check (char_length(bank_name) <= 40);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'document_settings_bank_account_len') then
    alter table public.document_settings
      add constraint document_settings_bank_account_len check (char_length(bank_account) <= 40);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'document_settings_bank_holder_len') then
    alter table public.document_settings
      add constraint document_settings_bank_holder_len check (char_length(bank_holder) <= 60);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'document_settings_provider_file_paths') then
    alter table public.document_settings
      add constraint document_settings_provider_file_paths check (
        (business_cert_path is null or business_cert_path ~ '^provider/business-cert-[0-9]+\.(pdf|png|jpg)$')
        and (bankbook_path is null or bankbook_path ~ '^provider/bankbook-[0-9]+\.(pdf|png|jpg)$')
      );
  end if;
end $$;

update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/png', 'image/jpeg', 'application/pdf']
where id = 'document-files';
