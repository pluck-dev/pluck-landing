"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Eye, EyeOff, Pencil, Trash2 } from "lucide-react";
import { daysUntil, ddayLabel, WARN_DAYS } from "@/lib/projects/dates";
import {
  credentialActionLabels,
  linkKindLabels,
  noteKindLabels,
  ownerLabels,
  renewalKindLabels,
  serviceLabels,
} from "@/lib/projects/labels";
import type { CredentialView } from "@/lib/projects/vault";
import {
  CREDENTIAL_SERVICES,
  LINK_KINDS,
  NOTE_KINDS,
  RENEWAL_KINDS,
  type ProjectRenewalRow,
  type ProjectRow,
} from "@/lib/supabase/types";
import {
  addNote,
  deleteCredential,
  deleteLink,
  deleteNote,
  deleteRenewal,
  loadProjectHub,
  loadRenewals,
  revealCredential,
  saveCredential,
  saveLink,
  saveRenewal,
  type ProjectHub,
} from "./projects-actions";
import { kstDate, useAdmin } from "./store";
import { Empty, fmtDate, fmtDateTime } from "./ui";

/**
 * Project hub sections that live in the 0010 tables. Unlike tasks/payments (browser →
 * Supabase), these go through Server Functions (projects-actions.ts): the vault has to
 * decrypt on the server, and the same code runs against the dev fixture store.
 */

export const hubKey = (projectId: string) => ["project-hub", projectId] as const;
export const RENEWALS_KEY = ["project-renewals"] as const;

export function useProjectHub(projectId: string) {
  return useQuery({
    queryKey: hubKey(projectId),
    queryFn: async () => {
      const r = await loadProjectHub(projectId);
      if (!r.ok) throw new Error(r.error);
      return r;
    },
    staleTime: 30_000,
  });
}

export function useRenewals() {
  return useQuery({
    queryKey: RENEWALS_KEY,
    queryFn: async () => {
      const r = await loadRenewals();
      if (!r.ok) throw new Error(r.error);
      return r.renewals;
    },
    staleTime: 60_000,
  });
}

/** Runs a hub action: busy flag, error toast, refetch of the hub (and renewals). */
function useHubRun(projectId: string) {
  const qc = useQueryClient();
  const { toast } = useAdmin();
  const [busy, start] = useTransition();
  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done?: string) =>
    new Promise<boolean>((resolve) =>
      start(async () => {
        try {
          const r = await fn();
          if (!r.ok) throw new Error(r.error);
          await Promise.all([
            qc.invalidateQueries({ queryKey: hubKey(projectId) }),
            qc.invalidateQueries({ queryKey: RENEWALS_KEY }),
          ]);
          if (done) toast(done);
          resolve(true);
        } catch (error) {
          toast((error as Error).message, "error");
          resolve(false);
        }
      }),
    );
  return { busy, run };
}

export function HubError({ error }: { error: Error | null }) {
  return <p className="adm-alert">{error?.message ?? "불러오지 못했어요."}</p>;
}

/** D-12 / D-day / D+3 with warn (≤30일) and over (지남) colours. */
export function DdayBadge({ date, today, warnDays = WARN_DAYS }: { date: string | null; today: string; warnDays?: number }) {
  if (!date) return null;
  const n = daysUntil(date, today);
  const tone = n < 0 ? "is-over" : n <= warnDays ? "is-soon" : "";
  return <span className={`adm-dday ${tone}`}>{ddayLabel(date, today)}</span>;
}

// ---------------------------------------------------------------------------
// 계정·접속 정보 (vault)
// ---------------------------------------------------------------------------

const REVEAL_SECONDS = 20;

export function VaultCard({ projectId, hub }: { projectId: string; hub: ProjectHub }) {
  const { toast } = useAdmin();
  const { busy, run } = useHubRun(projectId);
  const [editing, setEditing] = useState<CredentialView | "new" | null>(null);
  // Decrypted values live only here, only for REVEAL_SECONDS, and are dropped when the tab hides.
  const [shown, setShown] = useState<Record<string, { secret: string; until: number }>>({});
  const [now, setNow] = useState(0);
  const enabled = hub.vault === "ok";

  useEffect(() => {
    if (!Object.keys(shown).length) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      setShown((s) => {
        const next = Object.fromEntries(Object.entries(s).filter(([, v]) => v.until > now));
        return Object.keys(next).length === Object.keys(s).length ? s : next;
      });
      setNow(now);
    }, 1000);
    const hide = () => document.visibilityState === "hidden" && setShown({});
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [shown]);
  useEffect(() => () => setShown({}), []);

  const reveal = (c: CredentialView) =>
    run(async () => {
      if (shown[c.id]) {
        setShown((s) => Object.fromEntries(Object.entries(s).filter(([k]) => k !== c.id)));
        return { ok: true };
      }
      const r = await revealCredential(c.id, "reveal");
      if (r.ok) {
        const at = Date.now();
        setNow(at);
        setShown((s) => ({ ...s, [c.id]: { secret: r.secret, until: at + REVEAL_SECONDS * 1000 } }));
      }
      return r.ok ? { ok: true } : r;
    });

  const copy = (c: CredentialView) =>
    run(async () => {
      const r = await revealCredential(c.id, "copy");
      if (!r.ok) return r;
      await navigator.clipboard.writeText(r.secret);
      return { ok: true };
    }, "비밀번호를 복사했어요.");

  const remove = (c: CredentialView) => {
    if (!window.confirm(`'${c.label}' 계정 정보를 삭제할까요? 되돌릴 수 없어요.`)) return;
    run(() => deleteCredential(c.id), "삭제했어요.");
  };

  return (
    <section className="adm-card" aria-labelledby="vault-title">
      <div className="adm-card-head">
        <h2 id="vault-title">계정·접속 정보</h2>
        {enabled && editing !== "new" && (
          <button type="button" className="adm-btn adm-btn-sm" onClick={() => setEditing("new")}>
            계정 추가
          </button>
        )}
      </div>
      {hub.vault !== "ok" && (
        <p className="adm-alert" role="alert">
          {hub.vault === "missing"
            ? "보관함 열쇠(PROJECT_VAULT_KEY)가 설정되지 않았어요. 서버 환경 변수에 넣고 다시 배포해야 저장하고 볼 수 있어요."
            : "보관함 열쇠(PROJECT_VAULT_KEY)가 올바르지 않아요. base64로 된 32바이트 값이어야 해요."}
        </p>
      )}
      <p className="adm-footnote adm-vault-hint">
        비밀번호는 서버에서 암호화해 저장하고, 보기·복사할 때만 풀어요. 보기·복사는 모두 기록돼요.
      </p>

      {editing === "new" && (
        <CredentialForm
          projectId={projectId}
          busy={busy}
          onCancel={() => setEditing(null)}
          onSave={(input) => run(() => saveCredential(input), "저장했어요.").then((ok) => ok && setEditing(null))}
        />
      )}

      {hub.credentials.length ? (
        <ul className="adm-vault-list">
          {hub.credentials.map((c) =>
            editing !== "new" && editing?.id === c.id ? (
              <li key={c.id}>
                <CredentialForm
                  projectId={projectId}
                  credential={c}
                  busy={busy}
                  onCancel={() => setEditing(null)}
                  onSave={(input) => run(() => saveCredential(input), "저장했어요.").then((ok) => ok && setEditing(null))}
                />
              </li>
            ) : (
              <li key={c.id} className="adm-vault-item">
                <div className="adm-vault-head">
                  <strong>{c.label}</strong>
                  <span className="adm-badge adm-badge-soft">{serviceLabels[c.service]}</span>
                  <span className="adm-muted">{ownerLabels[c.owner]}</span>
                </div>
                <dl className="adm-vault-fields">
                  <div>
                    <dt>아이디</dt>
                    <dd className="adm-break">{c.login_id || "-"}</dd>
                  </div>
                  <div>
                    <dt>비밀번호</dt>
                    <dd>
                      {c.has_secret ? (
                        shown[c.id] ? (
                          <>
                            <code className="adm-secret" data-secret>
                              {shown[c.id].secret}
                            </code>
                            <span className="adm-muted adm-secret-timer">
                              {Math.max(0, Math.ceil((shown[c.id].until - now) / 1000))}초 뒤 가려요
                            </span>
                          </>
                        ) : (
                          <code className="adm-secret is-masked" aria-label="가려진 비밀번호">
                            ••••••••
                          </code>
                        )
                      ) : (
                        <span className="adm-muted">저장 안 함</span>
                      )}
                    </dd>
                  </div>
                  {c.url && (
                    <div>
                      <dt>접속 주소</dt>
                      <dd className="adm-break">
                        <a href={c.url} target="_blank" rel="noopener noreferrer">
                          {c.url}
                        </a>
                      </dd>
                    </div>
                  )}
                  {c.notes && (
                    <div>
                      <dt>메모</dt>
                      <dd className="adm-pre">{c.notes}</dd>
                    </div>
                  )}
                </dl>
                <div className="adm-vault-tools">
                  {c.has_secret && (
                    <>
                      <button
                        type="button"
                        className="adm-btn adm-btn-sm"
                        disabled={busy || !enabled}
                        onClick={() => reveal(c)}
                        aria-label={`${c.label} 비밀번호 ${shown[c.id] ? "가리기" : "보기"}`}
                      >
                        {shown[c.id] ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                        {shown[c.id] ? "가리기" : "보기"}
                      </button>
                      <button
                        type="button"
                        className="adm-btn adm-btn-sm"
                        disabled={busy || !enabled}
                        onClick={() => copy(c)}
                        aria-label={`${c.label} 비밀번호 복사`}
                      >
                        <Copy size={14} aria-hidden="true" /> 복사
                      </button>
                    </>
                  )}
                  {c.login_id && (
                    <button
                      type="button"
                      className="adm-btn adm-btn-sm"
                      onClick={() => navigator.clipboard.writeText(c.login_id!).then(() => toast("아이디를 복사했어요."))}
                      aria-label={`${c.label} 아이디 복사`}
                    >
                      아이디 복사
                    </button>
                  )}
                  <button
                    type="button"
                    className="adm-icon-btn"
                    disabled={busy || !enabled}
                    onClick={() => setEditing(c)}
                    aria-label={`${c.label} 수정`}
                  >
                    <Pencil size={15} aria-hidden="true" />
                  </button>
                  <button type="button" className="adm-icon-btn" disabled={busy} onClick={() => remove(c)} aria-label={`${c.label} 삭제`}>
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </div>
              </li>
            ),
          )}
        </ul>
      ) : (
        editing !== "new" && <Empty>Google·Supabase·GitHub·Vercel 같은 계정을 프로젝트별로 보관하세요.</Empty>
      )}

      <details className="adm-collapse adm-vault-log">
        <summary>열람·변경 기록 {hub.events.length ? `(${hub.events.length})` : ""}</summary>
        {hub.events.length ? (
          <ol className="adm-activity">
            {hub.events.map((e) => {
              const d = (e.detail ?? {}) as { label?: string; failed?: boolean };
              return (
                <li key={e.id}>
                  <time dateTime={e.created_at}>{fmtDateTime(e.created_at)}</time>
                  <span>
                    {d.label ?? "계정"} {credentialActionLabels[e.action] ?? e.action}
                    {d.failed && <em> 실패</em>}
                  </span>
                  <span className="adm-muted">{e.actor}</span>
                </li>
              );
            })}
          </ol>
        ) : (
          <Empty>기록이 아직 없어요.</Empty>
        )}
      </details>
    </section>
  );
}

type CredentialInput = {
  id: string | null;
  project_id: string;
  service: string;
  label: string;
  login_id: string;
  url: string;
  notes: string;
  owner: string;
  secret: string;
  clearSecret: boolean;
};

function CredentialForm({
  projectId,
  credential,
  busy,
  onSave,
  onCancel,
}: {
  projectId: string;
  credential?: CredentialView;
  busy: boolean;
  onSave: (input: CredentialInput) => void;
  onCancel: () => void;
}) {
  const [showSecret, setShowSecret] = useState(false);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => ref.current?.querySelector<HTMLSelectElement | HTMLInputElement>("select, input")?.focus(), []);
  return (
    <form
      ref={ref}
      className="adm-vault-form adm-stack"
      aria-label={credential ? `${credential.label} 수정` : "계정 추가"}
      autoComplete="off"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k) ?? "");
        onSave({
          id: credential?.id ?? null,
          project_id: projectId,
          service: get("service"),
          label: get("label"),
          login_id: get("login_id"),
          url: get("url"),
          notes: get("notes"),
          owner: get("owner"),
          secret: get("secret"),
          clearSecret: f.get("clear_secret") === "on",
        });
      }}
    >
      <div className="adm-pair">
        <label className="adm-label">
          서비스
          <select name="service" className="adm-input" defaultValue={credential?.service ?? "google"}>
            {CREDENTIAL_SERVICES.map((s) => (
              <option key={s} value={s}>
                {serviceLabels[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="adm-label">
          소유
          <select name="owner" className="adm-input" defaultValue={credential?.owner ?? "client"}>
            <option value="client">{ownerLabels.client}</option>
            <option value="pluck">{ownerLabels.pluck}</option>
          </select>
        </label>
      </div>
      <label className="adm-label">
        이름
        <input name="label" className="adm-input" required maxLength={120} defaultValue={credential?.label ?? ""} placeholder="예: 운영 Supabase 관리자" />
      </label>
      <label className="adm-label">
        아이디
        <input name="login_id" className="adm-input" maxLength={320} defaultValue={credential?.login_id ?? ""} autoComplete="off" />
      </label>
      <label className="adm-label">
        비밀번호
        <span className="adm-secret-input">
          <input
            name="secret"
            className="adm-input"
            type={showSecret ? "text" : "password"}
            maxLength={4000}
            autoComplete="new-password"
            spellCheck={false}
            placeholder={credential?.has_secret ? "비워 두면 그대로예요" : ""}
          />
          <button
            type="button"
            className="adm-icon-btn"
            onClick={() => setShowSecret((v) => !v)}
            aria-label={showSecret ? "입력한 비밀번호 가리기" : "입력한 비밀번호 보기"}
          >
            {showSecret ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
          </button>
        </span>
      </label>
      {credential?.has_secret && (
        <label className="adm-check-label">
          <input type="checkbox" name="clear_secret" /> 저장된 비밀번호 지우기
        </label>
      )}
      <label className="adm-label">
        접속 주소
        <input name="url" type="url" className="adm-input" maxLength={2000} defaultValue={credential?.url ?? ""} placeholder="https://" />
      </label>
      <label className="adm-label">
        메모 <span className="adm-muted">(암호화 안 돼요. 복구 코드 같은 비밀값은 비밀번호 칸에)</span>
        <textarea name="notes" className="adm-input" rows={2} maxLength={2000} defaultValue={credential?.notes ?? ""} />
      </label>
      <div className="adm-row-buttons">
        <button className="adm-btn adm-btn-primary" disabled={busy}>
          저장
        </button>
        <button type="button" className="adm-btn adm-btn-ghost" onClick={onCancel}>
          취소
        </button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------------------
// 링크
// ---------------------------------------------------------------------------

export function LinksCard({ project, hub }: { project: ProjectRow; hub: ProjectHub }) {
  const { busy, run } = useHubRun(project.id);
  const fixed = [
    project.repo_url && { id: "repo", label: "저장소", kind: "repo" as const, url: project.repo_url },
    project.live_url && { id: "live", label: "라이브 사이트", kind: "live" as const, url: project.live_url },
  ].filter(Boolean) as { id: string; label: string; kind: "repo" | "live"; url: string }[];
  return (
    <section className="adm-card" aria-labelledby="links-title">
      <div className="adm-card-head">
        <h2 id="links-title">링크</h2>
        <span className="adm-muted">저장소·라이브 주소는 개요에서 고쳐요</span>
      </div>
      {fixed.length + hub.links.length ? (
        <ul className="adm-hub-list">
          {[...fixed.map((l) => ({ ...l, fixed: true })), ...hub.links.map((l) => ({ ...l, fixed: false }))].map((l) => (
            <li key={l.id}>
              <span className="adm-badge adm-badge-soft">{linkKindLabels[l.kind]}</span>
              <span className="adm-hub-main">
                <strong>{l.label}</strong>
                <a className="adm-break" href={l.url} target="_blank" rel="noopener noreferrer">
                  {l.url}
                </a>
              </span>
              {!l.fixed && (
                <button
                  type="button"
                  className="adm-icon-btn"
                  disabled={busy}
                  aria-label={`${l.label} 링크 삭제`}
                  onClick={() => window.confirm(`'${l.label}' 링크를 삭제할까요?`) && run(() => deleteLink(l.id))}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Empty>스테이징·관리자·Figma·드라이브·분석 주소를 모아 두세요.</Empty>
      )}
      <form
        className="adm-inline-form adm-add-row"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          run(
            () =>
              saveLink({
                project_id: project.id,
                kind: f.get("kind"),
                label: String(f.get("label") ?? ""),
                url: String(f.get("url") ?? ""),
              }),
            "링크를 추가했어요.",
          ).then((ok) => ok && form.reset());
        }}
      >
        <label className="sr-only" htmlFor="link-kind">
          종류
        </label>
        <select id="link-kind" name="kind" className="adm-input adm-input-auto" defaultValue="staging">
          {LINK_KINDS.map((k) => (
            <option key={k} value={k}>
              {linkKindLabels[k]}
            </option>
          ))}
        </select>
        <label className="sr-only" htmlFor="link-label">
          이름
        </label>
        <input id="link-label" name="label" className="adm-input" placeholder="이름" required maxLength={80} />
        <label className="sr-only" htmlFor="link-url">
          주소
        </label>
        <input id="link-url" name="url" type="url" className="adm-input" placeholder="https://" required maxLength={2000} />
        <button className="adm-btn" disabled={busy}>
          추가
        </button>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 갱신·만료 일정
// ---------------------------------------------------------------------------

export function RenewalsCard({ projectId, hub }: { projectId: string; hub: ProjectHub }) {
  const { busy, run } = useHubRun(projectId);
  const today = kstDate();
  const save = (r: ProjectRenewalRow, patch: Partial<ProjectRenewalRow>) =>
    run(() => saveRenewal({ ...r, ...patch }), "저장했어요.");
  return (
    <section className="adm-card" aria-labelledby="renewals-title">
      <div className="adm-card-head">
        <h2 id="renewals-title">갱신·만료 일정</h2>
        <span className="adm-muted">{WARN_DAYS}일 전부터 목록에 알림이 떠요</span>
      </div>
      {hub.renewals.length ? (
        <ul className="adm-hub-list">
          {hub.renewals.map((r) => (
            <li key={r.id}>
              <DdayBadge date={r.expires_on} today={today} />
              <span className="adm-hub-main">
                <strong>
                  {r.label} <span className="adm-muted">· {renewalKindLabels[r.kind]}</span>
                </strong>
                <span className="adm-muted">
                  {fmtDate(r.expires_on)} 만료 · {ownerLabels[r.owner]} · {r.auto_renew ? "자동 갱신" : "수동 갱신"}
                  {r.notes ? ` · ${r.notes}` : ""}
                </span>
              </span>
              <span className="adm-hub-tools">
                <label className="sr-only" htmlFor={`renew-${r.id}`}>
                  {r.label} 새 만료일
                </label>
                <input
                  id={`renew-${r.id}`}
                  type="date"
                  className="adm-input adm-input-date"
                  defaultValue={r.expires_on}
                  key={r.expires_on}
                  disabled={busy}
                  onChange={(e) => e.target.value && e.target.value !== r.expires_on && save(r, { expires_on: e.target.value })}
                />
                <button
                  type="button"
                  className="adm-icon-btn"
                  disabled={busy}
                  aria-label={`${r.label} 삭제`}
                  onClick={() => window.confirm(`'${r.label}' 일정을 삭제할까요?`) && run(() => deleteRenewal(r.id))}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>도메인·SSL·호스팅·앱스토어 갱신일을 넣어 두면 만료 전에 알려 드려요.</Empty>
      )}
      <form
        className="adm-form-grid adm-add-row"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          run(
            () =>
              saveRenewal({
                project_id: projectId,
                kind: f.get("kind"),
                label: String(f.get("label") ?? ""),
                expires_on: String(f.get("expires_on") ?? ""),
                owner: f.get("owner"),
                auto_renew: f.get("auto_renew") === "on",
                notes: String(f.get("notes") ?? ""),
              }),
            "갱신 일정을 추가했어요.",
          ).then((ok) => ok && form.reset());
        }}
      >
        <label>
          종류
          <select name="kind" className="adm-input" defaultValue="domain">
            {RENEWAL_KINDS.map((k) => (
              <option key={k} value={k}>
                {renewalKindLabels[k]}
              </option>
            ))}
          </select>
        </label>
        <label>
          이름
          <input name="label" className="adm-input" required maxLength={120} placeholder="예: example.com" />
        </label>
        <label>
          만료일
          <input name="expires_on" type="date" className="adm-input" required />
        </label>
        <label>
          소유
          <select name="owner" className="adm-input" defaultValue="client">
            <option value="client">{ownerLabels.client}</option>
            <option value="pluck">{ownerLabels.pluck}</option>
          </select>
        </label>
        <label>
          메모
          <input name="notes" className="adm-input" maxLength={1000} placeholder="등록처, 결제 카드 등" />
        </label>
        <label className="adm-check-label">
          <input type="checkbox" name="auto_renew" /> 자동 갱신
        </label>
        <div className="adm-form-actions">
          <button className="adm-btn" disabled={busy}>
            추가
          </button>
        </div>
      </form>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 회의·작업 기록
// ---------------------------------------------------------------------------

export function NotesCard({ projectId, hub }: { projectId: string; hub: ProjectHub }) {
  const { busy, run } = useHubRun(projectId);
  return (
    <section className="adm-card" aria-labelledby="notes-title">
      <div className="adm-card-head">
        <h2 id="notes-title">회의·작업 기록</h2>
        <span className="adm-muted">{hub.notes.length}건</span>
      </div>
      <form
        className="adm-stack"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const f = new FormData(form);
          run(
            () =>
              addNote({
                project_id: projectId,
                kind: f.get("kind"),
                happened_on: String(f.get("happened_on") ?? ""),
                body: String(f.get("body") ?? ""),
              }),
            "기록했어요.",
          ).then((ok) => ok && form.reset());
        }}
      >
        <div className="adm-inline-form">
          <label className="sr-only" htmlFor="note-kind">
            종류
          </label>
          <select id="note-kind" name="kind" className="adm-input adm-input-auto" defaultValue="meeting">
            {NOTE_KINDS.map((k) => (
              <option key={k} value={k}>
                {noteKindLabels[k]}
              </option>
            ))}
          </select>
          <label className="sr-only" htmlFor="note-date">
            날짜
          </label>
          <input id="note-date" name="happened_on" type="date" className="adm-input adm-input-date" defaultValue={kstDate()} required />
        </div>
        <label className="sr-only" htmlFor="note-body">
          내용
        </label>
        <textarea id="note-body" name="body" className="adm-input" rows={3} required maxLength={10000} placeholder="결정한 것, 한 일, 다음 할 일" />
        <div>
          <button className="adm-btn" disabled={busy}>
            기록 추가
          </button>
        </div>
      </form>
      {hub.notes.length ? (
        <ol className="adm-note-log">
          {hub.notes.map((n) => (
            <li key={n.id}>
              <div className="adm-note-log-head">
                <span className="adm-badge adm-badge-soft">{noteKindLabels[n.kind]}</span>
                <time dateTime={n.happened_on}>{fmtDate(n.happened_on)}</time>
                <span className="adm-muted">{n.author}</span>
                <button
                  type="button"
                  className="adm-icon-btn"
                  disabled={busy}
                  aria-label={`${fmtDate(n.happened_on)} 기록 삭제`}
                  onClick={() => window.confirm("이 기록을 삭제할까요?") && run(() => deleteNote(n.id))}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
              <p className="adm-pre">{n.body}</p>
            </li>
          ))}
        </ol>
      ) : (
        <Empty>회의 내용·작업 메모를 날짜별로 남겨 두세요.</Empty>
      )}
    </section>
  );
}
