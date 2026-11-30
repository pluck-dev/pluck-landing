import "./revisions.css";
import { diffBodies, diffStats, diffWithContext, type DiffSeg } from "@/lib/documents/diff";
import { kstStamp } from "@/lib/documents/format";
import type { RevisionParty, RevisionStatus } from "@/lib/supabase/types";

/**
 * 계약서 문구 수정: diff card + history timeline. Screen only (never printed or in the PDF).
 * No hooks, so the public page renders it on the server and the admin in the client.
 */

export type RevisionItem = {
  id: string;
  seq: number;
  created_at: string;
  author: RevisionParty;
  author_name: string;
  body_before: string;
  body_after: string;
  memo: string;
  status: RevisionStatus;
  decided_by: RevisionParty | null;
  decided_at: string | null;
  decision_memo: string;
};

export type PartyNames = Record<RevisionParty, string>;

const STATUS: Record<RevisionStatus, string> = {
  pending: "확인 대기",
  accepted: "반영됨",
  rejected: "거절됨",
  withdrawn: "취소됨",
  superseded: "다시 제안됨",
};

function Segs({ segs }: { segs: DiffSeg[] }) {
  return (
    <>
      {segs.map((s, i) =>
        s.kind === "same" ? (
          <span key={i}>{s.text}</span>
        ) : s.kind === "add" ? (
          <ins key={i}>{s.text}</ins>
        ) : (
          <del key={i}>{s.text}</del>
        ),
      )}
    </>
  );
}

export function RevisionDiff({ before, after }: { before: string; after: string }) {
  const rows = diffBodies(before, after);
  const stats = diffStats(rows);
  const view = diffWithContext(rows, 1);
  return (
    <div className="rev-diff">
      <p className="rev-diff-stats">
        {[
          stats.changed ? `바뀐 줄 ${stats.changed}` : "",
          stats.added ? `추가 ${stats.added}` : "",
          stats.removed ? `삭제 ${stats.removed}` : "",
        ]
          .filter(Boolean)
          .join(" · ") || "바뀐 줄 없음"}
      </p>
      <ol className="rev-lines">
        {view.map((row, i) => {
          if (row.kind === "skip") {
            return (
              <li key={i} className="rev-skip">
                같은 줄 {row.count}개
              </li>
            );
          }
          const h = row.heading ? " is-heading" : "";
          if (row.kind === "same") return <li key={i} className={`rev-same${h}`}>{row.text}</li>;
          if (row.kind === "add") {
            return (
              <li key={i} className={`rev-add${h}`}>
                <span className="rev-mark" aria-label="추가">+</span>
                <ins>{row.text}</ins>
              </li>
            );
          }
          if (row.kind === "del") {
            return (
              <li key={i} className={`rev-del${h}`}>
                <span className="rev-mark" aria-label="삭제">−</span>
                <del>{row.text}</del>
              </li>
            );
          }
          return (
            <li key={i} className={`rev-change${h}`}>
              <p className="rev-before">
                <span className="rev-mark" aria-label="전">전</span>
                <span>
                  <Segs segs={row.before} />
                </span>
              </p>
              <p className="rev-after">
                <span className="rev-mark" aria-label="후">후</span>
                <span>
                  <Segs segs={row.after} />
                  {row.formatOnly && <em className="rev-note"> (서식만 바뀜)</em>}
                </span>
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Timeline, newest first. Each entry expands to its diff. */
export function RevisionHistory({ revisions, names }: { revisions: RevisionItem[]; names: PartyNames }) {
  if (!revisions.length) return null;
  const list = [...revisions].sort((a, b) => b.seq - a.seq);
  return (
    <ol className="rev-history">
      {list.map((r) => (
        <li key={r.id} className={`rev-entry is-${r.status}`}>
          <details>
            <summary>
              <span className="rev-entry-head">
                <strong>
                  {r.seq}. {names[r.author]}
                  {r.author_name && r.author_name !== names[r.author] ? ` (${r.author_name})` : ""} 제안
                </strong>
                <span className={`rev-badge is-${r.status}`}>{STATUS[r.status]}</span>
              </span>
              <span className="rev-entry-meta">
                {kstStamp(r.created_at)}
                {r.decided_at && r.decided_by && r.status !== "superseded" && r.status !== "withdrawn"
                  ? ` · ${names[r.decided_by]} ${r.status === "accepted" ? "동의" : "거절"} ${kstStamp(r.decided_at)}`
                  : r.decided_at
                    ? ` · ${kstStamp(r.decided_at)}`
                    : ""}
              </span>
              {r.memo && <span className="rev-entry-memo">“{r.memo}”</span>}
              {r.decision_memo && (
                <span className="rev-entry-memo">
                  {r.decided_by ? `${names[r.decided_by]}: ` : ""}“{r.decision_memo}”
                </span>
              )}
            </summary>
            <RevisionDiff before={r.body_before} after={r.body_after} />
          </details>
        </li>
      ))}
    </ol>
  );
}
