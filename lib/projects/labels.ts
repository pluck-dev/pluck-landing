import type { AccountOwner, CredentialService, LinkKind, NoteKind, RenewalKind } from "@/lib/supabase/types";

export const serviceLabels: Record<CredentialService, string> = {
  google: "Google",
  supabase: "Supabase",
  github: "GitHub",
  vercel: "Vercel",
  aws: "AWS",
  domain: "도메인",
  hosting: "호스팅",
  app_store: "앱스토어",
  other: "기타",
};

export const linkKindLabels: Record<LinkKind, string> = {
  repo: "저장소",
  live: "운영",
  staging: "스테이징",
  admin: "관리자",
  design: "디자인",
  drive: "드라이브",
  analytics: "분석",
  docs: "문서",
  other: "기타",
};

export const renewalKindLabels: Record<RenewalKind, string> = {
  domain: "도메인",
  ssl: "SSL",
  hosting: "호스팅",
  app_store: "앱스토어",
  saas: "SaaS 구독",
  other: "기타",
};

export const noteKindLabels: Record<NoteKind, string> = {
  meeting: "회의",
  work: "작업",
  call: "통화",
  memo: "메모",
};

export const ownerLabels: Record<AccountOwner, string> = {
  client: "고객 소유",
  pluck: "PLUCK 소유",
};

export const credentialActionLabels: Record<string, string> = {
  create: "추가",
  update: "수정",
  delete: "삭제",
  reveal: "보기",
  copy: "복사",
};
