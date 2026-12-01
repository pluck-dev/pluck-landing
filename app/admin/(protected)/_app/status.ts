import type { DocumentStatus, InquiryStatus, LeadStatus, ProjectStatus } from "@/lib/supabase/types";

/**
 * One source of truth for status colours across the admin (badges, inline status selects,
 * KPI tiles). CSS: `.adm-badge.is-<tone>` / `.adm-status-select.is-<tone>` in admin.css.
 *
 * Tone meaning (keep it when adding statuses):
 *   info    — new / in progress, our move       (신규, 진행 중, 발송, 미연락, 답장 받음)
 *   warn    — waiting on the other side / check (연락함, 견적 전달, 계약, 검수, 열람)
 *   success — closed well                       (수주, 완료, 유지보수, 서명 완료)
 *   danger  — broken / cancelled / overdue      (무효, D+n 지남)
 *   neutral — draft, idle, closed without a win (기획, 작성 중, 보류, 무산, 중단, 제외)
 */
export type Tone = "neutral" | "info" | "success" | "warn" | "danger";

const inquiry: Record<InquiryStatus, Tone> = {
  new: "info",
  contacted: "warn",
  quoted: "warn",
  won: "success",
  lost: "neutral",
  on_hold: "neutral",
};

const project: Record<ProjectStatus, Tone> = {
  planning: "neutral",
  contract: "warn",
  in_progress: "info",
  review: "warn",
  done: "success",
  maintenance: "success",
  paused: "neutral",
};

const lead: Record<LeadStatus, Tone> = {
  new: "info",
  contacted: "warn",
  replied: "info",
  won: "success",
  lost: "neutral",
  skip: "neutral",
};

const document: Record<DocumentStatus, Tone> = {
  draft: "neutral",
  sent: "info",
  viewed: "warn",
  signed: "success",
  void: "danger",
};

const tones = { inquiry, project, lead, document } as const;
type Domain = keyof typeof tones;
type StatusOf<D extends Domain> = keyof (typeof tones)[D];

export function statusTone<D extends Domain>(domain: D, status: StatusOf<D>): Tone {
  return ((tones[domain] as Record<string, Tone>)[status as string] ?? "neutral") as Tone;
}

/** Lead quality 상/중/하 (not a status, but the same palette). */
export function qualityTone(quality: string | null | undefined): Tone {
  return quality === "상" ? "success" : quality === "중" ? "warn" : "neutral";
}
