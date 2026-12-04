"use client";

import { useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, Check, Pencil, Trash2, X } from "lucide-react";
import { formatWon, projectStatusLabels, projectTypeLabels } from "@/lib/crm/constants";
import { isClosedProject, kstToday, matches, progressOf } from "@/lib/crm/derive";
import { documentNumber, kindLabels, statusLabel } from "@/lib/documents/format";
import { daysUntil, warrantyUntil, WARN_DAYS } from "@/lib/projects/dates";
import {
  parseForm,
  paymentShape,
  projectEditShape,
  projectShape,
  taskShape,
} from "@/lib/crm/validation";
import {
  PAYMENT_LABELS,
  PROJECT_STATUSES,
  PROJECT_TYPES,
  type PaymentLabel,
  type ProjectPaymentRow,
  type ProjectRenewalRow,
  type ProjectRow,
  type ProjectStatus,
} from "@/lib/supabase/types";
import { countBy } from "./dashboard";
import { useDocuments } from "./documents";
import { compare, useListState, useProjectList } from "./hooks";
import { useCrm } from "./mutations";
import { DdayBadge, HubError, LinksCard, NotesCard, RenewalsCard, useProjectHub, useRenewals, VaultCard } from "./project-hub";
import { navigate, useActivity, useAdmin, useTable } from "./store";
import {
  ActivityList,
  AdminLink,
  Empty,
  FilterTabs,
  fmtDate,
  PageHead,
  ProjectBadge,
  Kpi,
  Progress,
  Section,
  SkeletonRows,
  SortTh,
  StatusSelect,
  statusTone,
  Toolbar,
} from "./ui";

type SortKey = "created_at" | "name" | "status" | "progress" | "due_date" | "paid" | "contract_amount" | "outstanding";

const projectStatusOptions = PROJECT_STATUSES.map((s) => [s, projectStatusLabels[s]] as const);

export function ProjectStatusSelect({
  value,
  label,
  onChange,
}: {
  value: ProjectStatus;
  label: string;
  onChange: (s: ProjectStatus) => void;
}) {
  return (
    <StatusSelect
      value={value}
      label={label}
      options={projectStatusOptions}
      tone={(s) => statusTone("project", s)}
      onChange={onChange}
    />
  );
}

/** Shared "new project" form (projects list + client detail). */
export function NewProjectForm({ clientId }: { clientId?: string }) {
  const clients = useTable("clients");
  const crm = useCrm();
  const { toast } = useAdmin();
  if (!clientId && !clients.data?.length) {
    return (
      <p className="adm-muted">
        먼저 <AdminLink href="/admin/clients">고객</AdminLink>을 추가하세요.
      </p>
    );
  }
  return (
    <form
      className="adm-form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        try {
          const values = parseForm(projectShape, form);
          const client = clientId ?? String(new FormData(form).get("client_id") ?? "");
          if (!client) throw new Error("고객을 선택해 주세요.");
          crm.createProject(client, values);
        } catch (err) {
          toast((err as Error).message, "error");
        }
      }}
    >
      {!clientId && (
        <label>
          고객
          <select name="client_id" className="adm-input" required>
            {clients.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.company ? `${c.company} (${c.name})` : c.name}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        프로젝트명
        <input name="name" className="adm-input" required maxLength={120} />
      </label>
      <label>
        종류
        <select name="type" className="adm-input" defaultValue="website">
          {PROJECT_TYPES.map((t) => (
            <option key={t} value={t}>
              {projectTypeLabels[t]}
            </option>
          ))}
        </select>
      </label>
      <label>
        상태
        <select name="status" className="adm-input" defaultValue="planning">
          {PROJECT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {projectStatusLabels[s]}
            </option>
          ))}
        </select>
      </label>
      <label>
        시작일
        <input name="start_date" type="date" className="adm-input" />
      </label>
      <label>
        마감일
        <input name="due_date" type="date" className="adm-input" />
      </label>
      <label>
        계약 금액(원)
        <input name="contract_amount" inputMode="numeric" className="adm-input" defaultValue="0" />
      </label>
      <div className="adm-form-actions">
        <button className="adm-btn adm-btn-primary">추가</button>
      </div>
    </form>
  );
}

const paidPercent = (p: Pick<ProjectRow, "contract_amount" | "paid_amount">) =>
  Number(p.contract_amount) > 0 ? Math.min(100, Math.round((Number(p.paid_amount) / Number(p.contract_amount)) * 100)) : 0;

type Alert = { text: string; tone: "soon" | "over" };

/** List warnings: overdue unpaid payments, renewals and 하자보수 ending within WARN_DAYS. */
function projectAlerts(
  p: ProjectRow,
  payments: ProjectPaymentRow[],
  renewals: ProjectRenewalRow[],
  today: string,
): Alert[] {
  const alerts: Alert[] = [];
  const late = payments.filter((x) => x.project_id === p.id && !x.paid_at && x.due_date && x.due_date < today).length;
  if (late) alerts.push({ text: `미입금 ${late}건`, tone: "over" });
  const mine = renewals.filter((r) => r.project_id === p.id);
  const expired = mine.filter((r) => r.expires_on < today).length;
  if (expired) alerts.push({ text: `만료 ${expired}건`, tone: "over" });
  const soon = mine
    .map((r) => daysUntil(r.expires_on, today))
    .filter((n) => n >= 0 && n <= WARN_DAYS)
    .sort((a, b) => a - b)[0];
  if (soon !== undefined) alerts.push({ text: `갱신 ${soon === 0 ? "D-day" : `D-${soon}`}`, tone: "soon" });
  if (p.warranty_until) {
    const n = daysUntil(p.warranty_until, today);
    if (n >= 0 && n <= WARN_DAYS) alerts.push({ text: `하자보수 ${n === 0 ? "D-day" : `D-${n}`}`, tone: "soon" });
  }
  return alerts;
}

export function ProjectListView() {
  const [showHidden, setShowHidden] = useState(false);
  const visible = useProjectList();
  const everything = useProjectList(true);
  const visibleIds = new Set(visible.data.map((p) => p.id));
  const hiddenCount = everything.data.length - visible.data.length;
  const { data: all, isPending } = showHidden
    ? { data: everything.data.filter((p) => !visibleIds.has(p.id)), isPending: everything.isPending }
    : visible;
  const payments = useTable("payments");
  const renewals = useRenewals();
  const crm = useCrm();
  const list = useListState(PROJECT_STATUSES, { key: "created_at" as SortKey, dir: -1 });
  const counts = useMemo(() => countBy(all, (p) => p.status), [all]);
  const today = kstToday();

  const rows = useMemo(() => {
    const { key, dir } = list.sort;
    const value = (p: (typeof all)[number]) =>
      key === "progress"
        ? progressOf(p.taskDone, p.taskTotal)
        : key === "paid"
          ? paidPercent(p)
          : key === "outstanding"
            ? Math.max(0, Number(p.contract_amount) - Number(p.paid_amount))
            : key === "contract_amount"
              ? Number(p.contract_amount)
              : key === "status"
                ? PROJECT_STATUSES.indexOf(p.status)
                : p[key];
    return all
      .filter(
        (p) =>
          (!list.status || p.status === list.status) &&
          matches(list.deferredQ, p.name, p.client?.name, p.client?.company, p.notes),
      )
      .sort((a, b) => dir * compare(value(a), value(b)));
  }, [all, list.status, list.deferredQ, list.sort]);

  return (
    <>
      <PageHead title="프로젝트 관리">
        {(hiddenCount > 0 || showHidden) && (
          <button type="button" className="adm-btn adm-btn-ghost" aria-pressed={showHidden} onClick={() => setShowHidden((v) => !v)}>
            {showHidden ? "전체 목록으로" : `숨긴 프로젝트 ${hiddenCount}`}
          </button>
        )}
      </PageHead>
      <Toolbar
        end={
          <input
            className="adm-input adm-search-input"
            type="search"
            value={list.q}
            onChange={(e) => list.setQ(e.target.value)}
            placeholder="프로젝트, 고객, 노트 검색  ( / )"
            aria-label="프로젝트 검색"
            data-admin-search
          />
        }
      >
        <FilterTabs
          current={list.status}
          options={projectStatusOptions}
          counts={counts}
          total={all.length}
          onChange={list.setStatus}
        />
      </Toolbar>

      {isPending ? (
        <SkeletonRows cols={7} />
      ) : rows.length ? (
        <div className="adm-table-wrap">
          <table className="adm-table adm-table-dense adm-table-cards">
            <thead>
              <tr>
                <SortTh label="프로젝트" k="name" sort={list.sort} onSort={list.onSort} />
                <SortTh label="상태" k="status" sort={list.sort} onSort={list.onSort} />
                <SortTh label="진행률" k="progress" sort={list.sort} onSort={list.onSort} />
                <SortTh label="마감" k="due_date" sort={list.sort} onSort={list.onSort} />
                <SortTh label="입금" k="paid" sort={list.sort} onSort={list.onSort} />
                <SortTh label="미수금" k="outstanding" sort={list.sort} onSort={list.onSort} className="adm-num" />
                <th scope="col">알림</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const closed = isClosedProject(p.status);
                const alerts = projectAlerts(p, payments.data ?? [], renewals.data ?? [], today);
                return (
                  <tr key={p.id}>
                    <td className="adm-cell-main">
                      <AdminLink href={`/admin/projects/${p.id}`} className="adm-strong-link">
                        {p.name}
                      </AdminLink>
                      <span className="adm-sub">
                        {p.client ? p.client.company || p.client.name : "-"} · {projectTypeLabels[p.type]}
                      </span>
                    </td>
                    <td data-label="상태">
                      <ProjectStatusSelect
                        value={p.status}
                        label={`${p.name} 상태`}
                        onChange={(s) => crm.setProjectStatus(p.id, s)}
                      />
                    </td>
                    <td data-label="진행률">
                      <Progress value={progressOf(p.taskDone, p.taskTotal)} />
                    </td>
                    <td className="adm-nowrap" data-label="마감">
                      {fmtDate(p.due_date)}
                      {!closed && p.due_date && (
                        <>
                          {" "}
                          <DdayBadge date={p.due_date} today={today} warnDays={7} />
                        </>
                      )}
                    </td>
                    <td data-label="입금">
                      <span>
                        <Progress value={paidPercent(p)} />
                        <span className="adm-sub">계약 {formatWon(p.contract_amount)}</span>
                      </span>
                    </td>
                    <td className="adm-num" data-label="미수금">
                      {formatWon(Math.max(0, Number(p.contract_amount) - Number(p.paid_amount)))}
                    </td>
                    <td data-label="알림">
                      {alerts.length ? (
                        <span className="adm-alerts">
                          {alerts.map((a) => (
                            <span key={a.text} className={`adm-dday is-${a.tone}`}>
                              {a.text}
                            </span>
                          ))}
                        </span>
                      ) : (
                        <span className="adm-muted">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>
          {list.status || list.deferredQ
            ? "조건에 맞는 프로젝트가 없어요."
            : "아직 프로젝트가 없어요. 계약서가 서명되면 자동으로 생겨요. 문의에서 전환하거나 아래에서 추가해도 돼요."}
        </Empty>
      )}
      {!isPending && <p className="adm-footnote">{rows.length}개 표시</p>}

      <details className="adm-card adm-collapse">
        <summary>새 프로젝트 추가</summary>
        <NewProjectForm />
      </details>
    </>
  );
}

// ---------------------------------------------------------------------------
// Detail = project hub (tabs)
// ---------------------------------------------------------------------------

const TABS = [
  ["overview", "개요"],
  ["schedule", "일정"],
  ["payments", "결제"],
  ["vault", "계정"],
  ["links", "링크"],
  ["infra", "인프라·갱신"],
  ["maintenance", "하자보수"],
  ["log", "기록"],
] as const;
type Tab = (typeof TABS)[number][0];

/** ?tab= in the URL (replaceState) so reload/back keep the open tab. */
function useTab(): [Tab, (t: Tab) => void] {
  const pathname = usePathname();
  const params = useSearchParams();
  const raw = params.get("tab");
  const tab = (TABS.some(([k]) => k === raw) ? raw : "overview") as Tab;
  return [tab, (t) => navigate(t === "overview" ? pathname : `${pathname}?tab=${t}`, true)];
}

export function ProjectDetailView({ id }: { id: string }) {
  const projects = useTable("projects");
  const clients = useTable("clients");
  const inquiries = useTable("inquiries");
  const tasksQ = useTable("tasks");
  const paymentsQ = useTable("payments");
  const activity = useActivity("project", id);
  const hub = useProjectHub(id);
  const docs = useDocuments();
  const crm = useCrm();
  const { toast } = useAdmin();
  const [tab, setTab] = useTab();
  const [editingPay, setEditingPay] = useState<string | null>(null);

  const p = projects.data?.find((x) => x.id === id);
  const tasks = useMemo(() => (tasksQ.data ?? []).filter((t) => t.project_id === id), [tasksQ.data, id]);
  const payments = useMemo(
    () => (paymentsQ.data ?? []).filter((x) => x.project_id === id),
    [paymentsQ.data, id],
  );

  if (projects.isPending) return <SkeletonRows rows={6} cols={2} />;
  if (!p) return <Empty>프로젝트를 찾지 못했어요. 삭제됐거나 주소가 잘못됐어요.</Empty>;

  const client = clients.data?.find((c) => c.id === p.client_id) ?? null;
  const inquiry = p.inquiry_id ? inquiries.data?.find((i) => i.id === p.inquiry_id) : undefined;
  const done = tasks.filter((t) => t.done).length;
  const today = kstToday();
  const contract = Number(p.contract_amount);
  const paid = Number(p.paid_amount);
  const scheduled = payments.reduce((sum, pay) => sum + Number(pay.amount), 0);
  const closed = isClosedProject(p.status);
  const nextPayment = payments.find((x) => !x.paid_at);
  const linkedDocs = (docs.data?.documents ?? []).filter((d) => d.project_id === p.id || d.id === p.contract_id);
  const counts: Partial<Record<Tab, string>> = {
    schedule: `${done}/${tasks.length}`,
    payments: String(payments.length),
    ...(hub.data
      ? {
          vault: String(hub.data.credentials.length),
          links: String(hub.data.links.length + (p.repo_url ? 1 : 0) + (p.live_url ? 1 : 0)),
          infra: String(hub.data.renewals.length),
          log: String(hub.data.notes.length),
        }
      : {}),
  };
  const hubBody = (render: (h: NonNullable<typeof hub.data>) => React.ReactNode) =>
    hub.data ? render(hub.data) : hub.isPending ? <SkeletonRows rows={3} cols={2} /> : <HubError error={hub.error} />;

  return (
    <>
      <PageHead title={p.name} meta={<ProjectBadge status={p.status} />}>
        <button
          type="button"
          className="adm-btn adm-btn-ghost"
          title="관리자 목록·대시보드에서만 숨겨요. 데이터와 고객 링크는 그대로예요."
          onClick={() => {
            crm.setHidden("projects", p.id, !p.hidden_at);
            toast(p.hidden_at ? "프로젝트를 다시 보이게 했어요." : "프로젝트를 목록에서 숨겼어요.");
          }}
        >
          {p.hidden_at ? "다시 보이기" : "목록에서 숨기기"}
        </button>
        <AdminLink className="adm-btn adm-btn-ghost" href="/admin/projects">
          목록
        </AdminLink>
      </PageHead>

      <section className="adm-kpis adm-kpis-4" aria-label="프로젝트 요약">
        <Kpi
          label="마감"
          tone={!closed && p.due_date && p.due_date < today ? "warn" : undefined}
          value={p.due_date && !closed ? <DdayBadge date={p.due_date} today={today} warnDays={7} /> : fmtDate(p.due_date)}
          sub={p.due_date && !closed ? fmtDate(p.due_date) : projectStatusLabels[p.status]}
        />
        <Kpi label="계약 금액" value={formatWon(contract)} sub={`할 일 ${done}/${tasks.length}`} />
        <Kpi label="입금" value={`${paidPercent(p)}%`} sub={formatWon(paid)} />
        <Kpi label="미수금" tone={contract - paid > 0 ? "warn" : undefined} value={formatWon(Math.max(0, contract - paid))} />
      </section>

      <nav className="adm-subnav" aria-label="프로젝트 메뉴">
        {TABS.map(([key, label]) => (
          <button type="button" key={key} aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}>
            {label}
            {counts[key] && <span className="adm-count">{counts[key]}</span>}
          </button>
        ))}
      </nav>

      {tab === "overview" && (
        <div className="adm-detail">
          <div className="adm-stack-lg">
            <Section title="요약">
              <dl className="adm-dl">
                <div>
                  <dt>고객</dt>
                  <dd>
                    {client ? (
                      <AdminLink href={`/admin/clients/${client.id}`}>{client.company || client.name}</AdminLink>
                    ) : (
                      "-"
                    )}
                  </dd>
                </div>
                <div>
                  <dt>원 문의</dt>
                  <dd>
                    {inquiry ? (
                      <AdminLink href={`/admin/inquiries/${inquiry.id}`}>{fmtDate(inquiry.created_at)} 문의</AdminLink>
                    ) : (
                      "-"
                    )}
                  </dd>
                </div>
                <div>
                  <dt>기간</dt>
                  <dd>
                    {fmtDate(p.start_date)} ~ {fmtDate(p.due_date)}
                  </dd>
                </div>
                <div>
                  <dt>하자보수</dt>
                  <dd>
                    {p.warranty_until ? (
                      <>
                        {fmtDate(p.warranty_until)}까지 <DdayBadge date={p.warranty_until} today={today} />
                      </>
                    ) : (
                      <span className="adm-muted">{p.warranty_months ? `${p.warranty_months}개월 · 마감일·검수일 없음` : "-"}</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt>입금</dt>
                  <dd>
                    <Progress value={paidPercent(p)} />
                  </dd>
                </div>
                <div>
                  <dt>다음 입금</dt>
                  <dd>
                    {nextPayment ? (
                      <>
                        {nextPayment.label} {formatWon(nextPayment.amount)}
                        <span className="adm-sub">
                          {nextPayment.due_date ? fmtDate(nextPayment.due_date) : "날짜 미정"}
                          {nextPayment.note ? ` · ${nextPayment.note}` : ""}
                        </span>
                      </>
                    ) : (
                      "-"
                    )}
                  </dd>
                </div>
              </dl>
              <h3 className="adm-h3">견적서·계약서</h3>
              {linkedDocs.length ? (
                <ul className="adm-links">
                  {linkedDocs.map((d) => (
                    <li key={d.id}>
                      <AdminLink href={`/admin/documents/${d.id}`}>
                        {kindLabels[d.kind]} {documentNumber(d.number, d.version)}
                      </AdminLink>{" "}
                      <span className="adm-muted">
                        · {statusLabel(d.kind, d.status)}
                        {d.signed_at ? ` ${fmtDate(d.signed_at)}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="adm-muted">
                  {docs.isPending ? "불러오는 중…" : "연결된 문서가 없어요. 서명된 계약서에서 '프로젝트 만들기'를 누르면 연결돼요."}
                </p>
              )}
            </Section>
          </div>

          <div className="adm-stack-lg">
            <Section title="정보">
              <form
                // Remount when the row changes remotely so defaultValues stay current.
                key={`${p.id}:${p.name}:${p.status}:${p.type}:${p.start_date}:${p.due_date}:${p.contract_amount}:${p.repo_url}:${p.live_url}:${p.notes}`}
                className="adm-stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  try {
                    const values = parseForm(projectEditShape, e.currentTarget);
                    // 하자보수 runs from the due date until a 검수 완료일 is set.
                    const warranty =
                      p.warranty_months != null
                        ? { warranty_until: warrantyUntil({ accepted_on: p.accepted_on, due_date: values.due_date }, p.warranty_months) }
                        : {};
                    if (await crm.updateProject(p.id, { ...values, ...warranty })) toast("저장했어요.");
                  } catch (err) {
                    toast((err as Error).message, "error");
                  }
                }}
              >
                <label className="adm-label">
                  프로젝트명
                  <input name="name" className="adm-input" defaultValue={p.name} required maxLength={120} />
                </label>
                <div className="adm-pair">
                  <label className="adm-label">
                    종류
                    <select name="type" className="adm-input" defaultValue={p.type}>
                      {PROJECT_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {projectTypeLabels[t]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="adm-label">
                    상태
                    <select name="status" className="adm-input" defaultValue={p.status}>
                      {PROJECT_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {projectStatusLabels[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="adm-pair">
                  <label className="adm-label">
                    시작일
                    <input name="start_date" type="date" className="adm-input" defaultValue={p.start_date ?? ""} />
                  </label>
                  <label className="adm-label">
                    마감일
                    <input name="due_date" type="date" className="adm-input" defaultValue={p.due_date ?? ""} />
                  </label>
                </div>
                <label className="adm-label">
                  계약 금액(원)
                  <input name="contract_amount" inputMode="numeric" className="adm-input" defaultValue={String(contract)} />
                </label>
                <label className="adm-label">
                  저장소 URL
                  <input name="repo_url" type="url" className="adm-input" defaultValue={p.repo_url ?? ""} placeholder="https://github.com/…" />
                </label>
                <label className="adm-label">
                  라이브 URL
                  <input name="live_url" type="url" className="adm-input" defaultValue={p.live_url ?? ""} placeholder="https://" />
                </label>
                <label className="adm-label">
                  노트
                  <textarea name="notes" className="adm-input" rows={6} defaultValue={p.notes ?? ""} />
                </label>
                <button className="adm-btn adm-btn-primary">저장</button>
              </form>
            </Section>
          </div>
        </div>
      )}

      {tab === "schedule" && (
        <Section title="일정·마일스톤" actions={<Progress value={progressOf(done, tasks.length)} />}>
          {tasks.length ? (
            <ul className="adm-tasks">
              {tasks.map((task, index) => (
                <li key={task.id} className={task.done ? "is-done" : undefined}>
                  <button
                    className="adm-check"
                    aria-pressed={task.done}
                    aria-label={`${task.title} ${task.done ? "완료 취소" : "완료"}`}
                    onClick={() => crm.toggleTask(task)}
                  />
                  <span className="adm-task-title">
                    {task.title}
                    {task.due_date && (
                      <span className={!task.done && task.due_date < today ? "adm-overdue" : "adm-muted"}>
                        {" "}
                        · {fmtDate(task.due_date)}
                      </span>
                    )}
                  </span>
                  <span className="adm-task-tools">
                    <button
                      className="adm-icon-btn"
                      disabled={index === 0}
                      aria-label={`${task.title} 위로`}
                      onClick={() => crm.moveTask(task, "up")}
                    >
                      <ArrowUp size={15} aria-hidden="true" />
                    </button>
                    <button
                      className="adm-icon-btn"
                      disabled={index === tasks.length - 1}
                      aria-label={`${task.title} 아래로`}
                      onClick={() => crm.moveTask(task, "down")}
                    >
                      <ArrowDown size={15} aria-hidden="true" />
                    </button>
                    <button
                      className="adm-icon-btn"
                      aria-label={`${task.title} 삭제`}
                      onClick={() => crm.deleteTask(task)}
                    >
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>마일스톤(기획 확정, 디자인 검수, 오픈 등)을 날짜와 함께 넣으면 진행률이 계산돼요.</Empty>
          )}
          <form
            className="adm-inline-form adm-add-row"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              try {
                const { title, due_date } = parseForm(taskShape, form);
                crm.addTask(p.id, title, due_date);
                form.reset();
                (form.elements.namedItem("title") as HTMLInputElement | null)?.focus();
              } catch (err) {
                toast((err as Error).message, "error");
              }
            }}
          >
            <label className="sr-only" htmlFor="task-title">
              새 일정
            </label>
            <input id="task-title" name="title" className="adm-input" placeholder="새 일정·마일스톤" required maxLength={200} />
            <label className="sr-only" htmlFor="task-due">
              날짜
            </label>
            <input id="task-due" name="due_date" type="date" className="adm-input adm-input-date" />
            <button className="adm-btn">추가</button>
          </form>
        </Section>
      )}

      {tab === "payments" && (
        <Section
          title="결제 일정"
          actions={
            <span className="adm-muted">
              등록 {formatWon(scheduled)} / 계약 {formatWon(contract)}
            </span>
          }
        >
          {payments.length ? (
            <div className="adm-table-wrap">
              <table className="adm-table adm-table-tight adm-table-cards">
                <thead>
                  <tr>
                    <th scope="col">구분</th>
                    <th scope="col" className="adm-num">금액</th>
                    <th scope="col">예정일</th>
                    <th scope="col">입금</th>
                    <th scope="col">
                      <span className="sr-only">수정·삭제</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((pay) =>
                    editingPay === pay.id ? (
                      <PaymentEditRow
                        key={pay.id}
                        payment={pay}
                        onCancel={() => setEditingPay(null)}
                        onSave={(values) => {
                          crm.updatePayment(pay, values);
                          setEditingPay(null);
                          toast(`${pay.label} 금액·일정을 고쳤어요.`);
                        }}
                        onError={(m) => toast(m, "error")}
                      />
                    ) : (
                    <tr key={pay.id}>
                      <td className="adm-cell-main">
                        {pay.label}
                        {pay.note && <span className="adm-sub">{pay.note}</span>}
                      </td>
                      <td className="adm-num" data-label="금액">{formatWon(pay.amount)}</td>
                      <td data-label="예정일" className={`adm-nowrap ${!pay.paid_at && pay.due_date && pay.due_date < today ? "adm-overdue" : ""}`}>
                        {pay.due_date ? fmtDate(pay.due_date) : <span className="adm-muted">미정</span>}
                      </td>
                      <td data-label="입금">
                        <button
                          className={`adm-btn adm-btn-sm ${pay.paid_at ? "adm-btn-done" : ""}`}
                          onClick={() => crm.setPaymentPaid(pay, !pay.paid_at)}
                        >
                          {pay.paid_at ? `${fmtDate(pay.paid_at)} 입금` : "입금 확인"}
                        </button>
                      </td>
                      <td className="adm-nowrap">
                        <button className="adm-icon-btn" aria-label={`${pay.label} 수정`} onClick={() => setEditingPay(pay.id)}>
                          <Pencil size={15} aria-hidden="true" />
                        </button>
                        <button
                          className="adm-icon-btn"
                          aria-label={`${pay.label} 삭제`}
                          onClick={() => crm.deletePayment(pay)}
                        >
                          <Trash2 size={15} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty>선금·중도금·잔금 일정을 등록하세요. 계약서가 서명되면 자동으로 들어와요.</Empty>
          )}
          <form
            className="adm-inline-form adm-add-row"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              try {
                crm.addPayment(p.id, parseForm(paymentShape, form));
                form.reset();
              } catch (err) {
                toast((err as Error).message, "error");
              }
            }}
          >
            <label className="sr-only" htmlFor="pay-label">
              구분
            </label>
            <select id="pay-label" name="label" className="adm-input adm-input-auto">
              {PAYMENT_LABELS.map((label) => (
                <option key={label}>{label}</option>
              ))}
            </select>
            <label className="sr-only" htmlFor="pay-amount">
              금액
            </label>
            <input id="pay-amount" name="amount" inputMode="numeric" className="adm-input" placeholder="금액(원)" required />
            <label className="sr-only" htmlFor="pay-due">
              예정일
            </label>
            <input id="pay-due" name="due_date" type="date" className="adm-input adm-input-date" />
            <button className="adm-btn">추가</button>
          </form>
        </Section>
      )}

      {tab === "vault" && hubBody((h) => <VaultCard projectId={p.id} hub={h} />)}
      {tab === "links" && hubBody((h) => <LinksCard project={p} hub={h} />)}

      {tab === "infra" && (
        <div className="adm-stack-lg">
          {hubBody((h) => <RenewalsCard projectId={p.id} hub={h} />)}
          <NotesField
            project={p}
            field="infra_notes"
            title="환경·인프라 메모"
            hint="도메인 등록처, DNS, 호스팅·서버, 배포 방식, 환경 변수 위치. 비밀번호는 계정 탭에 넣어 주세요."
          />
        </div>
      )}

      {tab === "maintenance" && (
        <div className="adm-stack-lg">
          <WarrantyCard project={p} today={today} />
          <NotesField
            project={p}
            field="maintenance_notes"
            title="유지보수 메모"
            hint="유지보수 계약 여부·범위·월 비용, 하자 접수 내역 등."
          />
        </div>
      )}

      {tab === "log" && (
        <div className="adm-stack-lg">
          {hubBody((h) => <NotesCard projectId={p.id} hub={h} />)}
          <Section title="변경 기록">
            <ActivityList entries={activity.data} />
          </Section>
        </div>
      )}
    </>
  );
}

function NotesField({
  project,
  field,
  title,
  hint,
}: {
  project: ProjectRow;
  field: "infra_notes" | "maintenance_notes";
  title: string;
  hint: string;
}) {
  const crm = useCrm();
  const { toast } = useAdmin();
  const value = project[field] ?? "";
  return (
    <Section title={title}>
      <form
        key={`${project.id}:${value}`}
        className="adm-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const text = String(new FormData(e.currentTarget).get(field) ?? "").trim();
          if (await crm.updateProject(project.id, { [field]: text || null })) toast("저장했어요.");
        }}
      >
        <p className="adm-help">{hint}</p>
        <label className="sr-only" htmlFor={field}>
          {title}
        </label>
        <textarea id={field} name={field} className="adm-input" rows={8} defaultValue={value} maxLength={20000} />
        <div>
          <button className="adm-btn adm-btn-primary">저장</button>
        </div>
      </form>
    </Section>
  );
}

/** 하자보수: 검수 완료일(없으면 마감일) + 기간 → 종료일 (민법식 기간 계산, lib/projects/dates.ts). */
function WarrantyCard({ project, today }: { project: ProjectRow; today: string }) {
  const crm = useCrm();
  const { toast } = useAdmin();
  const [accepted, setAccepted] = useState(project.accepted_on ?? "");
  const [months, setMonths] = useState(project.warranty_months == null ? "" : String(project.warranty_months));
  const n = months === "" ? null : Math.min(120, Math.max(0, Math.round(Number(months) || 0)));
  const until = warrantyUntil({ accepted_on: accepted || null, due_date: project.due_date }, n);
  return (
    <Section
      title="하자보수"
      actions={project.warranty_until && <DdayBadge date={project.warranty_until} today={today} />}
    >
      <form
        className="adm-stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await crm.updateProject(project.id, {
            accepted_on: accepted || null,
            warranty_months: n,
            warranty_until: until,
          });
          if (ok) toast("저장했어요.");
        }}
      >
        <div className="adm-pair">
          <label className="adm-label">
            검수 완료일
            <input type="date" className="adm-input" value={accepted} onChange={(e) => setAccepted(e.target.value)} />
          </label>
          <label className="adm-label">
            기간(개월)
            <input
              type="number"
              min={0}
              max={120}
              inputMode="numeric"
              className="adm-input"
              value={months}
              onChange={(e) => setMonths(e.target.value)}
            />
          </label>
        </div>
        <p className="adm-note">
          {until ? (
            <>
              하자보수 종료일 <strong>{fmtDate(until)}</strong> ({accepted ? "검수 완료일" : "마감일"}부터 {n}개월)
            </>
          ) : (
            "검수 완료일(없으면 마감일)과 기간을 넣으면 종료일이 계산돼요."
          )}
        </p>
        <div>
          <button className="adm-btn adm-btn-primary">저장</button>
        </div>
      </form>
    </Section>
  );
}

/** 결제 일정 한 줄 고치기 (구분·금액·예정일·메모). */
function PaymentEditRow({
  payment,
  onSave,
  onCancel,
  onError,
}: {
  payment: ProjectPaymentRow;
  onSave: (values: { label: PaymentLabel; amount: number; due_date: string | null; note: string | null }) => void;
  onCancel: () => void;
  onError: (message: string) => void;
}) {
  const [label, setLabel] = useState<PaymentLabel>(payment.label);
  const [amount, setAmount] = useState(String(payment.amount));
  const [due, setDue] = useState(payment.due_date ?? "");
  const [note, setNote] = useState(payment.note ?? "");
  const save = () => {
    const n = Number(amount.replace(/[^\d]/g, ""));
    if (!amount.trim() || !Number.isFinite(n) || n < 0) {
      onError("금액을 숫자로 입력해 주세요.");
      return;
    }
    onSave({ label, amount: Math.round(n), due_date: due || null, note: note.trim() || null });
  };
  return (
    <tr className="adm-edit-row">
      <td data-label="구분">
        <select className="adm-input adm-input-auto" value={label} aria-label="구분" onChange={(e) => setLabel(e.target.value as PaymentLabel)}>
          {PAYMENT_LABELS.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
        <input className="adm-input" value={note} maxLength={200} placeholder="메모 (선택)" aria-label="메모" onChange={(e) => setNote(e.target.value)} />
      </td>
      <td className="adm-num" data-label="금액">
        <input
          className="adm-input"
          inputMode="numeric"
          value={amount}
          aria-label="금액(원)"
          autoFocus
          onChange={(e) => setAmount(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") save();
            if (e.key === "Escape") onCancel();
          }}
        />
      </td>
      <td data-label="예정일">
        <input type="date" className="adm-input adm-input-date" value={due} aria-label="예정일" onChange={(e) => setDue(e.target.value)} />
      </td>
      <td data-label="입금">{payment.paid_at ? `${fmtDate(payment.paid_at)} 입금` : <span className="adm-muted">미입금</span>}</td>
      <td className="adm-nowrap">
        <button className="adm-icon-btn" aria-label="저장" onClick={save}>
          <Check size={15} aria-hidden="true" />
        </button>
        <button className="adm-icon-btn" aria-label="취소" onClick={onCancel}>
          <X size={15} aria-hidden="true" />
        </button>
      </td>
    </tr>
  );
}
