import "server-only";
import type {
  DocumentProvider,
  DocumentRevisionRow,
  DocumentRow,
  RevisionParty,
} from "@/lib/supabase/types";
import { SITE_URL } from "@/lib/site";
import { diffBodies, diffStats } from "./diff";
import { documentNumber } from "./format";
import type { DocRepo } from "./repo";
import { normalizeRich } from "./rich";
import { contentHash } from "./service";

/**
 * 계약서 문구 수정 (0007). Either side proposes a new clause body for a sent/viewed
 * contract; the other side accepts (applied atomically by document_revision_accept),
 * rejects, or counter-proposes (the pending one becomes 'superseded'). One pending
 * proposal per document; signing waits until nothing is pending. Only documents.body
 * is revisable; amounts, items and 별첨 still need a new version.
 * Shared by the public page (/d/[token], service role) and the admin actions (RLS).
 */

export const REVISION_BODY_MAX = 60000;
export const REVISION_MEMO_MAX = 1000;

/** What the browser may see (no IP hash / user agent). */
export type RevisionView = Omit<DocumentRevisionRow, "ip_hash" | "user_agent">;

export function revisionViews(rows: DocumentRevisionRow[]): RevisionView[] {
  return rows.map((row) => {
    const rest: Partial<DocumentRevisionRow> = { ...row };
    delete rest.ip_hash;
    delete rest.user_agent;
    return rest as RevisionView;
  });
}

export function isRevisable(doc: Pick<DocumentRow, "kind" | "status">) {
  return doc.kind === "contract" && (doc.status === "sent" || doc.status === "viewed");
}

export type RevisionResult = { ok: true; revision: DocumentRevisionRow } | { ok: false; error: string };

/** Trigger / RPC messages → what to tell a person. */
export function revisionError(error: unknown): string {
  const message = error instanceof Error ? error.message : "";
  if (/outdated body/.test(message)) return "그사이 계약서 문구가 바뀌었어요. 새로고침해서 최신 내용을 확인해 주세요.";
  if (/one_pending|duplicate key/.test(message)) return "확인을 기다리는 수정 제안이 이미 있어요. 새로고침해 주세요.";
  if (/no longer pending|already/.test(message)) return "이미 처리된 제안이에요. 새로고침해 주세요.";
  if (/can no longer be revised|is signed|is void/.test(message)) return "서명 전 계약서만 문구를 고칠 수 있어요.";
  if (/0007_document_revisions/.test(message)) return message;
  return "";
}

export async function proposeRevision(
  repo: DocRepo,
  doc: DocumentRow,
  input: {
    author: RevisionParty;
    authorName: string;
    body: string;
    memo: string;
    expectedHash: string;
    provider: DocumentProvider;
    /** The pending proposal this one replaces (상대 제안 → 다시 제안, or 내 제안 고치기). */
    replaces?: string | null;
    ipHash?: string | null;
    userAgent?: string | null;
  },
): Promise<RevisionResult> {
  if (!isRevisable(doc)) return { ok: false, error: "서명 전 계약서만 문구를 고칠 수 있어요." };
  if (contentHash(doc, input.provider) !== input.expectedHash) {
    return { ok: false, error: "그사이 계약서 문구가 바뀌었어요. 새로고침해서 최신 내용을 확인해 주세요." };
  }
  if (input.body.length > REVISION_BODY_MAX * 2) return { ok: false, error: "본문이 너무 길어요." };
  const body = normalizeRich(input.body, REVISION_BODY_MAX);
  if (!body.trim()) return { ok: false, error: "본문이 비어 있어요." };
  if (body === normalizeRich(doc.body, REVISION_BODY_MAX) || diffStats(diffBodies(doc.body, body)).total === 0) {
    return { ok: false, error: "바뀐 문구가 없어요." };
  }

  const pending = (await repo.revisions(doc.id)).find((r) => r.status === "pending");
  if (pending) {
    if (pending.id !== input.replaces) {
      return {
        ok: false,
        error:
          pending.author === input.author
            ? "보낸 수정 제안이 아직 확인 전이에요. 새로고침해 주세요."
            : "확인을 기다리는 수정 제안이 있어요. 먼저 확인해 주세요.",
      };
    }
    const closed = await repo.decideRevision(pending.id, {
      status: pending.author === input.author ? "withdrawn" : "superseded",
      decided_by: input.author,
      decision_memo: "",
    });
    if (!closed) return { ok: false, error: "이미 처리된 제안이에요. 새로고침해 주세요." };
  }

  const revision = await repo.addRevision({
    document_id: doc.id,
    author: input.author,
    author_name: input.authorName.slice(0, 60),
    body_before: doc.body,
    body_after: body,
    memo: input.memo.slice(0, REVISION_MEMO_MAX),
    ip_hash: input.ipHash ?? null,
    user_agent: input.userAgent?.slice(0, 500) ?? null,
  });
  return { ok: true, revision };
}

export type RevisionDecisionKind = "accept" | "reject" | "withdraw";

export async function decideRevision(
  repo: DocRepo,
  doc: DocumentRow,
  input: { revisionId: string; by: RevisionParty; decision: RevisionDecisionKind; memo: string; provider: DocumentProvider },
): Promise<RevisionResult> {
  const revision = (await repo.revisions(doc.id)).find((r) => r.id === input.revisionId);
  if (!revision) return { ok: false, error: "제안을 찾을 수 없어요. 새로고침해 주세요." };
  if (revision.status !== "pending") return { ok: false, error: "이미 처리된 제안이에요. 새로고침해 주세요." };
  const own = revision.author === input.by;
  const memo = input.memo.slice(0, REVISION_MEMO_MAX);

  if (input.decision === "withdraw") {
    if (!own) return { ok: false, error: "내가 보낸 제안만 취소할 수 있어요." };
    const done = await repo.decideRevision(revision.id, { status: "withdrawn", decided_by: input.by, decision_memo: memo });
    return done ? { ok: true, revision: done } : { ok: false, error: "이미 처리된 제안이에요. 새로고침해 주세요." };
  }
  if (own) return { ok: false, error: "내가 보낸 제안은 상대가 확인해야 해요." };

  if (input.decision === "reject") {
    const done = await repo.decideRevision(revision.id, { status: "rejected", decided_by: input.by, decision_memo: memo });
    return done ? { ok: true, revision: done } : { ok: false, error: "이미 처리된 제안이에요. 새로고침해 주세요." };
  }

  if (!isRevisable(doc)) return { ok: false, error: "서명 전 계약서만 문구를 고칠 수 있어요." };
  if (doc.body !== revision.body_before) {
    return { ok: false, error: "그사이 계약서 문구가 바뀌었어요. 새로고침해서 최신 내용을 확인해 주세요." };
  }
  // Hash of the agreed wording: the provider seal row added with it belongs to this text.
  const hash = contentHash({ ...doc, body: revision.body_after }, input.provider);
  await repo.acceptRevision(revision.id, input.by, memo, hash);
  return { ok: true, revision: { ...revision, status: "accepted", decided_by: input.by, decision_memo: memo } };
}

/** On void / new version: nothing may stay pending on a document that can no longer change. */
export async function closePendingRevision(repo: DocRepo, doc: DocumentRow, memo: string) {
  if (doc.kind !== "contract") return;
  const pending = (await repo.revisions(doc.id)).find((r) => r.status === "pending");
  if (!pending) return;
  await repo.decideRevision(pending.id, {
    status: pending.author === "provider" ? "withdrawn" : "rejected",
    decided_by: "provider",
    decision_memo: memo,
  });
}

// ---------------------------------------------------------------------------
// Discord (client actions only; same webhook as inquiries and signing)
// ---------------------------------------------------------------------------

const ACTION_TITLE = {
  proposed: "계약서 문구 수정 요청",
  accepted: "계약서 수정 제안 동의",
  rejected: "계약서 수정 제안 거절",
  withdrawn: "계약서 수정 요청 취소",
} as const;

export async function notifyRevision(
  doc: DocumentRow,
  action: keyof typeof ACTION_TITLE,
  revision: Pick<DocumentRevisionRow, "seq" | "author_name" | "memo" | "decision_memo" | "body_before" | "body_after">,
) {
  const webhook = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!webhook) return;
  const who = doc.recipient_company || doc.recipient_name || "고객";
  const stats = diffStats(diffBodies(revision.body_before, revision.body_after));
  const note = action === "proposed" || action === "withdrawn" ? revision.memo : revision.decision_memo;
  try {
    await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        allowed_mentions: { parse: [] },
        embeds: [
          {
            title: `${ACTION_TITLE[action]} · ${who}`.slice(0, 250),
            url: `${SITE_URL}/admin/documents/${doc.id}`,
            color: action === "accepted" ? 0x2f9e6b : action === "rejected" ? 0xc0392b : 0xe0a526,
            fields: [
              { name: "문서", value: documentNumber(doc.number, doc.version), inline: true },
              { name: "제안", value: `${revision.seq}번`, inline: true },
              { name: "바뀐 줄", value: `수정 ${stats.changed} · 추가 ${stats.added} · 삭제 ${stats.removed}`, inline: true },
              { name: "건명", value: (doc.title || "-").slice(0, 200), inline: false },
              ...(action === "proposed" && revision.author_name
                ? [{ name: "요청한 분", value: revision.author_name.slice(0, 100), inline: false }]
                : []),
              ...(note ? [{ name: "메모", value: note.slice(0, 900), inline: false }] : []),
            ],
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
  } catch (error) {
    console.error("[documents] discord webhook failed", error);
  }
}
