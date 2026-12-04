"use client";

import { navigate, usePrefetch } from "./store";
import {
  inquiryStatusLabels,
  leadStatusLabels,
  projectStatusLabels,
} from "@/lib/crm/constants";
import { statusLabel } from "@/lib/documents/format";
import type {
  ActivityLogRow,
  DocumentKind,
  DocumentStatus,
  InquiryStatus,
  ProjectStatus,
} from "@/lib/supabase/types";
import { statusTone, type Tone } from "./status";

export { qualityTone, statusTone, type Tone } from "./status";

const dateFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const dateTimeFmt = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Seoul",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function fmtDate(value: string | null | undefined) {
  if (!value) return "-";
  const d = value.length === 10 ? new Date(`${value}T00:00:00+09:00`) : new Date(value);
  return dateFmt.format(d).replace(/\.\s?$/, "");
}

export function fmtDateTime(value: string) {
  return dateTimeFmt.format(new Date(value));
}

/** Page header: title (+ meta such as a status badge) on the left, actions on the right. */
export function PageHead({
  title,
  meta,
  children,
}: {
  title: string;
  meta?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <header className="adm-head">
      <div className="adm-head-title">
        <h1>{title}</h1>
        {meta && <span className="adm-head-meta">{meta}</span>}
      </div>
      {children && <div className="adm-head-actions">{children}</div>}
    </header>
  );
}

/** Row under the page head: filter tabs on the left, search/selects on the right. */
export function Toolbar({ children, end }: { children?: React.ReactNode; end?: React.ReactNode }) {
  return (
    <div className="adm-toolbar">
      {children && <div className="adm-toolbar-group">{children}</div>}
      {end && <div className="adm-toolbar-group">{end}</div>}
    </div>
  );
}

/** Card with a title row (h2 + optional actions). Extra props go to the <section>. */
export function Section({
  title,
  titleId,
  actions,
  className,
  children,
  ...rest
}: Omit<React.HTMLAttributes<HTMLElement>, "title"> & {
  title: React.ReactNode;
  titleId?: string;
  actions?: React.ReactNode;
}) {
  return (
    <section {...rest} className={className ? `adm-card ${className}` : "adm-card"}>
      <div className="adm-card-head">
        <h2 id={titleId}>{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** KPI tile; a link when href is given. tone: info (needs attention) / warn (money or time at risk). */
export function Kpi({
  label,
  value,
  sub,
  tone,
  href,
  loading,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  tone?: "info" | "warn";
  href?: string;
  loading?: boolean;
}) {
  const cls = tone ? `adm-kpi is-${tone}` : "adm-kpi";
  const body = (
    <>
      <span className="adm-kpi-label">{label}</span>
      {loading ? <span className="adm-skel adm-skel-kpi" /> : <strong className="adm-kpi-value">{value}</strong>}
      {sub != null && <span className="adm-kpi-sub">{sub}</span>}
    </>
  );
  return href ? (
    <AdminLink href={href} className={cls}>
      {body}
    </AdminLink>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: React.ReactNode }) {
  return <span className={`adm-badge is-${tone}`}>{children}</span>;
}

export function InquiryBadge({ status }: { status: InquiryStatus }) {
  return <Badge tone={statusTone("inquiry", status)}>{inquiryStatusLabels[status]}</Badge>;
}

export function ProjectBadge({ status }: { status: ProjectStatus }) {
  return <Badge tone={statusTone("project", status)}>{projectStatusLabels[status]}</Badge>;
}

export function DocumentBadge({ kind, status }: { kind: DocumentKind; status: DocumentStatus }) {
  return <Badge tone={statusTone("document", status)}>{statusLabel(kind, status)}</Badge>;
}

/** Inline status <select> styled as the status badge (same tone mapping). */
export function StatusSelect<S extends string>({
  value,
  label,
  options,
  tone,
  onChange,
  large = false,
}: {
  value: S;
  label: string;
  options: readonly (readonly [S, string])[];
  tone: (s: S) => Tone;
  onChange: (s: S) => void;
  large?: boolean;
}) {
  return (
    <select
      className={`adm-status-select is-${tone(value)}${large ? " adm-status-select-lg" : ""}`}
      value={value}
      aria-label={label}
      onChange={(e) => onChange(e.target.value as S)}
    >
      {options.map(([s, text]) => (
        <option key={s} value={s}>
          {text}
        </option>
      ))}
    </select>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <span className="adm-progress" role="img" aria-label={`진행률 ${value}%`}>
      <span className="adm-progress-bar">
        <span style={{ width: `${value}%` }} />
      </span>
      <span className="adm-progress-num">{value}%</span>
    </span>
  );
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="adm-empty">{children}</p>;
}

/** Status filter chips with live counts; state lives in the URL (?status=). */
export function FilterTabs<T extends string>({
  current,
  options,
  counts,
  total,
  onChange,
}: {
  current?: T;
  options: readonly (readonly [T, string])[];
  counts: Partial<Record<T, number>>;
  total: number;
  onChange: (value?: T) => void;
}) {
  return (
    <nav className="adm-tabs" aria-label="상태 필터">
      <button type="button" aria-current={!current ? "page" : undefined} onClick={() => onChange()}>
        전체 <span className="adm-count">{total}</span>
      </button>
      {options.map(([value, label]) => (
        <button
          type="button"
          key={value}
          aria-current={current === value ? "page" : undefined}
          onClick={() => onChange(value)}
        >
          {label} <span className="adm-count">{counts[value] ?? 0}</span>
        </button>
      ))}
    </nav>
  );
}

/**
 * In-app link: plain <a> (cmd/ctrl-click and middle-click still open a tab), but a
 * normal click is a client-side history push — no server round trip. Hover
 * prefetches the detail's activity/attachments.
 */
export function AdminLink({
  href,
  children,
  className,
  ...rest
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const prefetch = usePrefetch();
  return (
    <a
      {...rest}
      href={href}
      className={className}
      onMouseEnter={() => prefetch(href)}
      onFocus={() => prefetch(href)}
      onClick={(e) => {
        rest.onClick?.(e);
        if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        navigate(href);
      }}
    >
      {children}
    </a>
  );
}

export function SortTh<K extends string>({
  label,
  k,
  sort,
  onSort,
  className,
}: {
  label: string;
  k: K;
  sort: { key: K; dir: 1 | -1 };
  onSort: (key: K) => void;
  className?: string;
}) {
  const active = sort.key === k;
  return (
    <th
      scope="col"
      className={className}
      aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : undefined}
    >
      <button type="button" className="adm-sort" onClick={() => onSort(k)}>
        {label}
        <span aria-hidden="true">{active ? (sort.dir === 1 ? "↑" : "↓") : ""}</span>
      </button>
    </th>
  );
}

export function SkeletonRows({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="adm-table-wrap" aria-busy="true" aria-label="불러오는 중">
      <table className="adm-table">
        <tbody>
          {Array.from({ length: rows }, (_, r) => (
            <tr key={r}>
              {Array.from({ length: cols }, (_, c) => (
                <td key={c}>
                  <span className="adm-skel" />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const actionLabels: Record<string, string> = {
  created: "생성",
  updated: "수정",
  deleted: "삭제",
  status_changed: "상태 변경",
  memo_updated: "메모 수정",
  converted: "프로젝트로 전환",
  completed: "완료 처리",
  reopened: "완료 취소",
  marked_paid: "입금 확인",
  marked_unpaid: "입금 취소",
  created_from_contract: "계약서 서명으로 생성",
  contract_linked: "계약서 내용 반영",
  hidden: "목록에서 숨김",
  unhidden: "다시 보이기",
};

const entityLabels: Record<string, string> = {
  inquiry: "문의",
  client: "고객",
  project: "프로젝트",
  task: "할 일",
  payment: "입금",
  lead: "영업 리드",
};

function describe(entry: ActivityLogRow) {
  const detail = (entry.detail ?? {}) as Record<string, unknown>;
  const parts: string[] = [];
  if (entry.action === "status_changed" || entry.action === "converted") {
    const from = detail.from as string | undefined;
    const to = detail.to as string | undefined;
    const labels = (entry.entity === "lead" ? leadStatusLabels : inquiryStatusLabels) as Record<string, string>;
    const label = (v?: string) =>
      v ? labels[v] ?? (projectStatusLabels as Record<string, string>)[v] ?? v : "-";
    if (to) parts.push(`${label(from)} → ${label(to)}`);
  }
  if (typeof detail.title === "string") parts.push(detail.title);
  if (typeof detail.label === "string") parts.push(detail.label);
  return parts.join(" · ");
}

export function ActivityList({ entries }: { entries?: ActivityLogRow[] }) {
  if (!entries) return <span className="adm-skel adm-skel-block" aria-label="불러오는 중" />;
  if (!entries.length) return <Empty>기록이 아직 없어요.</Empty>;
  return (
    <ol className="adm-activity">
      {entries.map((entry) => (
        <li key={entry.id}>
          <time dateTime={entry.created_at}>{fmtDateTime(entry.created_at)}</time>
          <span>
            {entityLabels[entry.entity] ?? entry.entity} {actionLabels[entry.action] ?? entry.action}
            {describe(entry) && <em> {describe(entry)}</em>}
          </span>
          <span className="adm-muted">
            {entry.actor.startsWith("public:") ? "문의 폼" : entry.actor === "system:contract-sign" ? "고객 서명" : entry.actor}
          </span>
        </li>
      ))}
    </ol>
  );
}
