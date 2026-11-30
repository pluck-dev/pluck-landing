"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { DocumentPaper, type PaperDoc } from "@/components/documents/paper";
import { QrSvg } from "@/components/documents/qr";
import { SignaturePad, type SignaturePadHandle } from "@/components/documents/signature-pad";
import {
  addDays,
  autoPaymentTerms,
  computeTotals,
  DEFAULT_PROVIDER,
  documentNumber,
  documentPasscode,
  formatWon,
  FULL_PREPAY_UNDER,
  itemAmount,
  kindLabels,
  koreanAmount,
  PAYMENT_PLAN_LABELS,
  PAYMENT_TERMS,
  planOf,
  shareMessage,
  statusLabel,
  todayKst,
  type PaymentPlan,
} from "@/lib/documents/format";
import { CONTRACT_TEMPLATE_NOTE, contractTemplate } from "@/lib/documents/template";
import { matches } from "@/lib/crm/derive";
import { SITE_URL } from "@/lib/site";
import {
  DOCUMENT_STATUSES,
  type DocumentKind,
  type DocumentProvider,
  type DocumentRow,
  type DocumentSettingsRow,
  type DocumentStatus,
} from "@/lib/supabase/types";
import {
  contractFromQuote,
  deleteDraft,
  loadDocumentDetail,
  loadDocuments,
  newVersion,
  saveDraft,
  saveSeal,
  saveSettings,
  sendDocument,
  voidDocument,
  type DraftInput,
} from "./documents-actions";
import { compare } from "./hooks";
import { navigate, useAdmin, useTable } from "./store";
import { AdminLink, Empty, fmtDate, fmtDateTime, PageHead, SkeletonRows, SortTh } from "./ui";

const DOCS_KEY = ["documents"] as const;

function useDocuments() {
  return useQuery({
    queryKey: DOCS_KEY,
    queryFn: async () => {
      const result = await loadDocuments();
      if (!result.ok) throw new Error(result.error);
      return result;
    },
    staleTime: 15_000,
  });
}

const docUrl = (token: string) => `${SITE_URL}/d/${token}`;

function StatusBadge({ kind, status }: { kind: DocumentKind; status: DocumentStatus }) {
  return <span className={`adm-badge adm-doc-st-${status}`}>{statusLabel(kind, status)}</span>;
}

// ---------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------

type SortKey = "created_at" | "number" | "customer" | "total" | "issue_date";

export function DocumentListView() {
  const docs = useDocuments();
  const params = useSearchParams();
  const [kind, setKind] = useState<DocumentKind | undefined>(() => {
    const k = params.get("kind");
    return k === "quote" || k === "contract" ? k : undefined;
  });
  const [status, setStatus] = useState<DocumentStatus | undefined>();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "created_at", dir: -1 });
  const onSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  const all = useMemo(() => docs.data?.documents ?? [], [docs.data]);
  const byKind = useMemo(() => all.filter((d) => !kind || d.kind === kind), [all, kind]);
  const counts = useMemo(() => {
    const c: Partial<Record<DocumentStatus, number>> = {};
    for (const d of byKind) c[d.status] = (c[d.status] ?? 0) + 1;
    return c;
  }, [byKind]);
  const rows = useMemo(() => {
    const value = (d: DocumentRow) =>
      sort.key === "customer" ? d.recipient_company || d.recipient_name : d[sort.key];
    return byKind
      .filter((d) => !status || d.status === status)
      .filter((d) => matches(q.trim(), d.number, d.title, d.recipient_company, d.recipient_name))
      .sort((a, b) => sort.dir * compare(value(a), value(b)));
  }, [byKind, status, q, sort]);

  return (
    <>
      <PageHead title="견적서·계약서">
        <input
          className="adm-input adm-search-input"
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="번호, 건명, 고객 검색  ( / )"
          aria-label="문서 검색"
          data-admin-search
        />
        <AdminLink className="adm-btn adm-btn-ghost" href="/admin/documents/settings">
          설정
        </AdminLink>
        <AdminLink className="adm-btn" href="/admin/documents/new?kind=contract">
          계약서 작성
        </AdminLink>
        <AdminLink className="adm-btn adm-btn-primary" href="/admin/documents/new?kind=quote">
          견적서 작성
        </AdminLink>
      </PageHead>

      <div className="adm-doc-filters">
        <nav className="adm-tabs" aria-label="종류 필터">
          {([undefined, "quote", "contract"] as const).map((k) => (
            <button
              type="button"
              key={k ?? "all"}
              aria-current={kind === k ? "page" : undefined}
              onClick={() => setKind(k)}
            >
              {k ? kindLabels[k] : "전체"}{" "}
              <span className="adm-count">{k ? all.filter((d) => d.kind === k).length : all.length}</span>
            </button>
          ))}
        </nav>
        <nav className="adm-tabs" aria-label="상태 필터">
          <button type="button" aria-current={!status ? "page" : undefined} onClick={() => setStatus(undefined)}>
            모든 상태 <span className="adm-count">{byKind.length}</span>
          </button>
          {DOCUMENT_STATUSES.map((s) => (
            <button
              type="button"
              key={s}
              aria-current={status === s ? "page" : undefined}
              onClick={() => setStatus(s)}
            >
              {statusLabel(kind ?? "contract", s)} <span className="adm-count">{counts[s] ?? 0}</span>
            </button>
          ))}
        </nav>
      </div>

      {docs.error ? (
        <p className="adm-alert" role="alert">
          {docs.error.message}
        </p>
      ) : docs.isPending ? (
        <SkeletonRows cols={6} />
      ) : rows.length ? (
        <div className="adm-table-wrap">
          <table className="adm-table adm-table-dense">
            <thead>
              <tr>
                <SortTh label="번호" k="number" sort={sort} onSort={onSort} />
                <SortTh label="고객 · 건명" k="customer" sort={sort} onSort={onSort} />
                <SortTh label="합계" k="total" sort={sort} onSort={onSort} className="adm-num" />
                <th scope="col">상태</th>
                <th scope="col" className="adm-num">열람</th>
                <SortTh label="발행일" k="issue_date" sort={sort} onSort={onSort} />
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td className="adm-nowrap">
                    <AdminLink href={`/admin/documents/${d.id}`} className="adm-strong-link">
                      {documentNumber(d.number, d.version)}
                    </AdminLink>
                    <span className="adm-sub">{kindLabels[d.kind]}</span>
                  </td>
                  <td>
                    {d.recipient_company || d.recipient_name || "-"}
                    <span className="adm-sub">{d.title || "건명 없음"}</span>
                  </td>
                  <td className="adm-num adm-nowrap">{formatWon(d.total)}</td>
                  <td>
                    <StatusBadge kind={d.kind} status={d.status} />
                  </td>
                  <td className="adm-num">{d.view_count || "-"}</td>
                  <td className="adm-nowrap adm-muted">{fmtDate(d.issue_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty>
          {q || status || kind ? "조건에 맞는 문서가 없어요." : "아직 문서가 없어요. 오른쪽 위에서 견적서를 작성해 보세요."}
        </Empty>
      )}
      {!docs.isPending && !docs.error && <p className="adm-footnote">{rows.length}건 표시</p>}
    </>
  );
}

// ---------------------------------------------------------------------------
// Editor / detail
// ---------------------------------------------------------------------------

type FormItem = { key: string; name: string; description: string; qty: string; unit: string; unit_price: string };

type Form = {
  kind: DocumentKind;
  title: string;
  client_id: string;
  project_id: string;
  quote_id: string | null;
  recipient_company: string;
  recipient_name: string;
  recipient_email: string;
  recipient_phone: string;
  recipient_address: string;
  issue_date: string;
  valid_until: string;
  term_start: string;
  term_end: string;
  items: FormItem[];
  notes: string;
  payment_terms: string;
  /** Quote: 결제 조건 select. "auto" = text follows the 공급가 (500만원 rule). */
  payment_plan: PaymentPlan;
  body: string;
  deposit_percent: string;
  warranty_months: string;
  court: string;
};

let seq = 0;
const key = () => `i${++seq}`;
const blankItem = (): FormItem => ({ key: key(), name: "", description: "", qty: "1", unit: "식", unit_price: "" });

function formFrom(doc: DocumentRow): Form {
  return {
    kind: doc.kind,
    title: doc.title,
    client_id: doc.client_id ?? "",
    project_id: doc.project_id ?? "",
    quote_id: doc.quote_id,
    recipient_company: doc.recipient_company,
    recipient_name: doc.recipient_name,
    recipient_email: doc.recipient_email,
    recipient_phone: doc.recipient_phone,
    recipient_address: doc.recipient_address,
    issue_date: doc.issue_date,
    valid_until: doc.valid_until ?? "",
    term_start: doc.term_start ?? "",
    term_end: doc.term_end ?? "",
    items: doc.items.map((i) => ({
      key: key(),
      name: i.name,
      description: i.description,
      qty: String(i.qty),
      unit: i.unit,
      unit_price: String(i.unit_price),
    })),
    notes: doc.notes,
    payment_terms: doc.payment_terms,
    payment_plan: planOf(doc.payment_terms, doc.subtotal, doc.options.payment_plan),
    body: doc.body,
    deposit_percent: String(doc.options.deposit_percent ?? 50),
    warranty_months: String(doc.options.warranty_months ?? 3),
    court: doc.options.court ?? "서울중앙지방법원",
  };
}

function newForm(kind: DocumentKind, settings: DocumentSettingsRow): Form {
  const today = todayKst();
  const deposit = settings.deposit_percent;
  const form: Form = {
    kind,
    title: "",
    client_id: "",
    project_id: "",
    quote_id: null,
    recipient_company: "",
    recipient_name: "",
    recipient_email: "",
    recipient_phone: "",
    recipient_address: "",
    issue_date: today,
    valid_until: kind === "quote" ? addDays(today, settings.quote_valid_days) : "",
    term_start: "",
    term_end: "",
    items: [blankItem()],
    notes: "",
    payment_terms: kind === "quote" ? autoPaymentTerms(0) : "",
    payment_plan: kind === "quote" ? "auto" : "custom",
    body: "",
    deposit_percent: String(deposit),
    warranty_months: String(settings.warranty_months),
    court: settings.court,
  };
  if (kind === "contract") form.body = templateFor(form, settings);
  return form;
}

const num = (v: string) => {
  const n = Number(String(v).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function itemsOf(form: Form) {
  return form.items
    .filter((i) => i.name.trim() || num(i.unit_price) > 0)
    .map((i) => {
      const qty = num(i.qty);
      const unit_price = Math.round(num(i.unit_price));
      return {
        name: i.name.trim(),
        description: i.description.trim(),
        qty,
        unit: i.unit.trim(),
        unit_price,
        amount: itemAmount({ qty, unit_price }),
      };
    });
}

/** The terms as saved: in "auto" mode they always follow the current 공급가. */
function termsOf(form: Form) {
  if (form.kind !== "quote") return form.payment_terms;
  return form.payment_plan === "auto" ? autoPaymentTerms(computeTotals(itemsOf(form)).subtotal) : form.payment_terms;
}

function templateFor(form: Form, settings: DocumentSettingsRow) {
  const totals = computeTotals(itemsOf(form));
  return contractTemplate({
    providerName: settings.company_name || DEFAULT_PROVIDER.company_name,
    clientName: form.recipient_company || form.recipient_name,
    title: form.title,
    total: totals.total,
    depositPercent: num(form.deposit_percent),
    warrantyMonths: num(form.warranty_months),
    court: form.court,
    termStart: form.term_start || null,
    termEnd: form.term_end || null,
  });
}

function toInput(form: Form, id: string | null): DraftInput {
  return {
    id,
    kind: form.kind,
    title: form.title,
    client_id: form.client_id || null,
    project_id: form.project_id || null,
    quote_id: form.quote_id,
    recipient_company: form.recipient_company,
    recipient_name: form.recipient_name,
    recipient_email: form.recipient_email,
    recipient_phone: form.recipient_phone,
    recipient_address: form.recipient_address,
    issue_date: form.issue_date,
    valid_until: form.kind === "quote" ? form.valid_until || null : null,
    term_start: form.term_start || null,
    term_end: form.term_end || null,
    items: itemsOf(form).map((i) => ({
      name: i.name,
      description: i.description,
      qty: i.qty,
      unit: i.unit,
      unit_price: i.unit_price,
    })),
    notes: form.notes,
    payment_terms: termsOf(form),
    body: form.kind === "contract" ? form.body : "",
    options:
      form.kind === "contract"
        ? {
            deposit_percent: num(form.deposit_percent),
            warranty_months: num(form.warranty_months),
            court: form.court,
          }
        : { payment_plan: form.payment_plan },
  };
}

function providerFrom(settings: DocumentSettingsRow): DocumentProvider {
  return {
    company_name: settings.company_name || DEFAULT_PROVIDER.company_name,
    representative: settings.representative || DEFAULT_PROVIDER.representative,
    email: settings.email,
    phone: settings.phone,
    address: settings.address,
    business_number: settings.business_number,
  };
}

function paperFromForm(form: Form, doc: DocumentRow | null): PaperDoc {
  const items = itemsOf(form);
  return {
    kind: form.kind,
    number: doc?.number ?? null,
    version: doc?.version ?? 1,
    status: doc?.status ?? "draft",
    title: form.title,
    recipient_company: form.recipient_company,
    recipient_name: form.recipient_name,
    recipient_email: form.recipient_email,
    recipient_phone: form.recipient_phone,
    recipient_address: form.recipient_address,
    issue_date: form.issue_date,
    valid_until: form.valid_until || null,
    term_start: form.term_start || null,
    term_end: form.term_end || null,
    items,
    ...computeTotals(items),
    notes: form.notes,
    payment_terms: termsOf(form),
    body: form.body,
    options: {},
    signed_at: doc?.signed_at ?? null,
    content_hash: doc?.content_hash ?? null,
  };
}

export function DocumentEditorView({ id }: { id?: string }) {
  const docs = useDocuments();
  const [sent, setSent] = useState<DocumentRow | null>(null);
  const params = useSearchParams();
  const doc = id ? docs.data?.documents.find((d) => d.id === id) ?? null : null;

  if (docs.error) return <p className="adm-alert" role="alert">{docs.error.message}</p>;
  if (docs.isPending || !docs.data) return <SkeletonRows rows={8} cols={2} />;
  if (id && !doc) return <Empty>문서를 찾지 못했어요. 삭제됐거나 주소가 잘못됐어요.</Empty>;
  const kind = (doc?.kind ?? (params.get("kind") === "contract" ? "contract" : "quote")) as DocumentKind;
  return (
    <>
      <Editor
        key={doc ? `${doc.id}:${doc.updated_at}` : `new:${kind}`}
        doc={doc}
        kind={kind}
        settings={docs.data.settings}
        seal={docs.data.seal}
        all={docs.data.documents}
        onSent={setSent}
      />
      {sent && <SentDialog doc={sent} onClose={() => setSent(null)} />}
    </>
  );
}

/** Shown right after 발송: link, QR and 열람 비밀번호 with a ready-to-paste message. */
function SentDialog({ doc, onClose }: { doc: DocumentRow; onClose: () => void }) {
  const url = docUrl(doc.public_token);
  return (
    <div className="adm-doc-sent-backdrop" role="presentation" onClick={onClose}>
      <div
        className="adm-card adm-doc-sent"
        role="dialog"
        aria-modal="true"
        aria-labelledby="adm-doc-sent-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.key === "Escape" && onClose()}
      >
        <h2 id="adm-doc-sent-title" className="adm-card-title">
          발송했어요. 링크와 비밀번호를 전달해 주세요
        </h2>
        <SharePanel doc={doc} url={url} />
        <div className="adm-doc-sent-foot">
          <button type="button" className="adm-btn" onClick={onClose} autoFocus>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}

/** Link + QR + 열람 비밀번호 (보낸 날짜 YYYYMMDD) + a copy button for the ready message. */
function SharePanel({ doc, url }: { doc: DocumentRow; url: string }) {
  const { toast } = useAdmin();
  const code = documentPasscode(doc);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareMessage(doc.kind, url, code));
      toast("링크와 열람 비밀번호를 복사했어요.");
    } catch {
      toast("복사하지 못했어요. 직접 선택해 복사해 주세요.", "error");
    }
  };
  return (
    <div className="adm-doc-share">
      <QrSvg value={url} size={120} label="문서 링크 QR" />
      <div className="adm-stack">
        <input className="adm-input" readOnly value={url} onFocus={(e) => e.currentTarget.select()} aria-label="문서 링크" />
        <div className="adm-doc-code">
          <span>
            열람 비밀번호: <strong data-testid="doc-passcode">{code}</strong>
          </span>
          <button type="button" className="adm-btn adm-btn-sm adm-btn-primary" onClick={copy}>
            링크·비밀번호 복사
          </button>
        </div>
        <p className="adm-muted">
          받는 분은 링크(또는 출력물 QR)를 열고 비밀번호 = 보낸 날짜 8자리를 입력해야 문서를 볼 수 있어요. 받는 사람에게만 보내 주세요.
        </p>
      </div>
    </div>
  );
}

function Editor({
  doc,
  kind,
  settings,
  seal,
  all,
  onSent,
}: {
  doc: DocumentRow | null;
  kind: DocumentKind;
  settings: DocumentSettingsRow;
  seal: string | null;
  all: DocumentRow[];
  onSent: (doc: DocumentRow) => void;
}) {
  const qc = useQueryClient();
  const { toast } = useAdmin();
  const clients = useTable("clients");
  const projects = useTable("projects");
  const [form, setForm] = useState<Form>(() => (doc ? formFrom(doc) : newForm(kind, settings)));
  const [busy, startBusy] = useTransition();
  const editable = !doc || doc.status === "draft";
  const detail = useQuery({
    queryKey: ["document-detail", doc?.id, doc?.updated_at],
    enabled: Boolean(doc && doc.status !== "draft"),
    queryFn: async () => {
      const r = await loadDocumentDetail(doc!.id);
      if (!r.ok) throw new Error(r.error);
      return r;
    },
  });

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const setItem = (i: number, patch: Partial<FormItem>) =>
    setForm((f) => ({ ...f, items: f.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }));
  const moveItem = (i: number, d: -1 | 1) =>
    setForm((f) => {
      const items = [...f.items];
      const j = i + d;
      if (j < 0 || j >= items.length) return f;
      [items[i], items[j]] = [items[j], items[i]];
      return { ...f, items };
    });

  const items = itemsOf(form);
  const totals = computeTotals(items);
  const provider = doc?.provider ?? providerFrom(settings);
  const paper = paperFromForm(form, doc);
  const signatures = detail.data?.signatures ?? [];
  const url = doc && doc.status !== "draft" ? docUrl(doc.public_token) : null;
  const quote = doc?.quote_id ? all.find((d) => d.id === doc.quote_id) : form.quote_id ? all.find((d) => d.id === form.quote_id) : null;
  const contracts = doc?.kind === "quote" ? all.filter((d) => d.quote_id === doc.id) : [];
  const successor = doc?.superseded_by ? all.find((d) => d.id === doc.superseded_by) : null;
  const predecessor = doc?.supersedes_id ? all.find((d) => d.id === doc.supersedes_id) : null;
  const clientProjects = (projects.data ?? []).filter((p) => !form.client_id || p.client_id === form.client_id);

  const refresh = () => qc.invalidateQueries({ queryKey: DOCS_KEY });

  const run = (fn: () => Promise<void>) =>
    startBusy(async () => {
      try {
        await fn();
      } catch (error) {
        toast((error as Error).message, "error");
      }
    });

  const save = () =>
    run(async () => {
      const r = await saveDraft(toInput(form, doc?.id ?? null));
      if (!r.ok) throw new Error(r.error);
      await refresh();
      toast("저장했어요.");
      if (!doc) navigate(`/admin/documents/${r.doc.id}`, true);
    });

  const send = () =>
    run(async () => {
      if (!doc) return;
      const ok = window.confirm(
        `발송하면 링크와 QR이 만들어지고, 이후에는 내용을 고칠 수 없어요(고치려면 새 버전).\n메일이나 문자는 보내지 않아요. 링크를 직접 전달해 주세요.\n\n받는 분은 열람 비밀번호 = 보낸 날짜 8자리(오늘 보내면 ${todayKst().replace(/-/g, "")})를 입력해야 열 수 있어요.\n\n발송할까요?`,
      );
      if (!ok) return;
      const saved = await saveDraft(toInput(form, doc.id));
      if (!saved.ok) throw new Error(saved.error);
      const r = await sendDocument(doc.id);
      if (!r.ok) throw new Error(r.error);
      await refresh();
      onSent(r.doc);
      toast(
        r.sealApplied
          ? `발송했어요. 열람 비밀번호는 ${documentPasscode(r.doc)} 예요.`
          : "발송했어요. 도장/서명이 설정에 없어 공급자 칸이 비어 있어요.",
      );
    });

  const copyLink = () =>
    run(async () => {
      if (!url || !doc) return;
      const code = documentPasscode(doc);
      await navigator.clipboard.writeText(shareMessage(doc.kind, url, code));
      toast(`링크와 열람 비밀번호(${code})를 복사했어요.`);
    });

  const doVoid = () =>
    run(async () => {
      if (!doc || !window.confirm("이 문서를 무효 처리할까요? 고객 링크에 무효 안내가 표시돼요.")) return;
      const r = await voidDocument(doc.id);
      if (!r.ok) throw new Error(r.error);
      await refresh();
      toast("무효 처리했어요.");
    });

  const doVersion = () =>
    run(async () => {
      if (!doc || !window.confirm("내용을 복사한 새 버전(작성 중)을 만들고, 지금 문서는 무효 처리할까요?")) return;
      const r = await newVersion(doc.id);
      if (!r.ok) throw new Error(r.error);
      await refresh();
      navigate(`/admin/documents/${r.doc.id}`);
      toast(`v${r.doc.version} 을 만들었어요.`);
    });

  const doContract = () =>
    run(async () => {
      if (!doc) return;
      const r = await contractFromQuote(doc.id);
      if (!r.ok) throw new Error(r.error);
      await refresh();
      navigate(`/admin/documents/${r.doc.id}`);
      toast("계약서 초안을 만들었어요. 조항을 검토해 주세요.");
    });

  const doDelete = () =>
    run(async () => {
      if (!doc || !window.confirm("작성 중인 문서를 삭제할까요?")) return;
      const r = await deleteDraft(doc.id);
      if (!r.ok) throw new Error(r.error);
      await refresh();
      navigate("/admin/documents");
      toast("삭제했어요.");
    });

  const pdfHref = doc ? `/api/documents/${doc.id}/pdf` : null;
  const title = doc ? `${kindLabels[doc.kind]} ${documentNumber(doc.number, doc.version)}` : `새 ${kindLabels[kind]}`;

  return (
    <>
      <PageHead title={title}>
        {doc && <StatusBadge kind={doc.kind} status={doc.status} />}
        <AdminLink className="adm-btn adm-btn-ghost" href="/admin/documents">
          목록
        </AdminLink>
        {pdfHref && (
          <>
            <a className="adm-btn" href={`${pdfHref}?inline=1`} target="_blank" rel="noopener">
              미리보기
            </a>
            <a className="adm-btn" href={pdfHref} download>
              PDF
            </a>
            <a className="adm-btn" href={`${pdfHref}?inline=1`} target="_blank" rel="noopener" title="PDF를 새 탭에서 열어 인쇄해요">
              인쇄
            </a>
          </>
        )}
        {url && (
          <button type="button" className="adm-btn" onClick={copyLink} disabled={busy} title="링크와 열람 비밀번호를 함께 복사해요">
            링크 복사 <span className="adm-muted">· 비밀번호 {documentPasscode(doc!)}</span>
          </button>
        )}
        {doc?.kind === "quote" && doc.status !== "void" && (
          <button type="button" className="adm-btn" onClick={doContract} disabled={busy}>
            계약서 만들기
          </button>
        )}
        {doc && doc.status !== "draft" && !doc.superseded_by && (
          <button type="button" className="adm-btn" onClick={doVersion} disabled={busy}>
            새 버전 만들기
          </button>
        )}
        {doc && doc.status !== "void" && doc.status !== "draft" && (
          <button type="button" className="adm-btn" onClick={doVoid} disabled={busy}>
            무효 처리
          </button>
        )}
        {doc?.status === "draft" && (
          <button type="button" className="adm-btn" onClick={doDelete} disabled={busy}>
            삭제
          </button>
        )}
        {editable && (
          <button type="button" className="adm-btn" onClick={save} disabled={busy}>
            {doc ? "저장" : "저장하고 계속"}
          </button>
        )}
        {doc?.status === "draft" && (
          <button type="button" className="adm-btn adm-btn-primary" onClick={send} disabled={busy}>
            발송
          </button>
        )}
      </PageHead>

      {(successor || predecessor || quote || contracts.length > 0) && (
        <p className="adm-note adm-doc-links">
          {predecessor && (
            <>
              이전 버전 <AdminLink href={`/admin/documents/${predecessor.id}`}>{documentNumber(predecessor.number, predecessor.version)}</AdminLink>
            </>
          )}
          {successor && (
            <>
              새 버전 <AdminLink href={`/admin/documents/${successor.id}`}>{documentNumber(successor.number, successor.version)}</AdminLink>
            </>
          )}
          {quote && (
            <>
              원본 견적서 <AdminLink href={`/admin/documents/${quote.id}`}>{documentNumber(quote.number, quote.version)}</AdminLink>
            </>
          )}
          {contracts.map((c) => (
            <span key={c.id}>
              계약서 <AdminLink href={`/admin/documents/${c.id}`}>{documentNumber(c.number, c.version)}</AdminLink>
            </span>
          ))}
        </p>
      )}

      <div className={`adm-doc-layout ${editable ? "is-edit" : "is-view"}`}>
        {editable ? (
          <form
            className="adm-stack-lg"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <section className="adm-card">
              <h2 className="adm-card-title">받는 곳</h2>
              <div className="adm-form-grid">
                <label className="adm-span-2">
                  고객 불러오기
                  <select
                    className="adm-input"
                    value={form.client_id}
                    onChange={(e) => {
                      const c = clients.data?.find((x) => x.id === e.target.value);
                      setForm((f) => ({
                        ...f,
                        client_id: e.target.value,
                        project_id: "",
                        ...(c
                          ? {
                              recipient_company: c.company ?? "",
                              recipient_name: c.name,
                              recipient_email: c.email ?? "",
                              recipient_phone: c.phone ?? "",
                            }
                          : {}),
                      }));
                    }}
                  >
                    <option value="">직접 입력</option>
                    {(clients.data ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.company ? `${c.company} · ${c.name}` : c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  회사/상호
                  <input className="adm-input" value={form.recipient_company} maxLength={120} onChange={(e) => set("recipient_company", e.target.value)} />
                </label>
                <label>
                  담당자
                  <input className="adm-input" value={form.recipient_name} maxLength={60} onChange={(e) => set("recipient_name", e.target.value)} />
                </label>
                <label>
                  이메일
                  <input className="adm-input" type="email" value={form.recipient_email} maxLength={120} onChange={(e) => set("recipient_email", e.target.value)} />
                </label>
                <label>
                  연락처
                  <input className="adm-input" value={form.recipient_phone} maxLength={40} onChange={(e) => set("recipient_phone", e.target.value)} />
                </label>
                {form.kind === "contract" && (
                  <label className="adm-span-2">
                    주소
                    <input className="adm-input" value={form.recipient_address} maxLength={200} onChange={(e) => set("recipient_address", e.target.value)} />
                  </label>
                )}
              </div>
            </section>

            <section className="adm-card">
              <h2 className="adm-card-title">문서</h2>
              <div className="adm-form-grid">
                <label className="adm-span-2">
                  {form.kind === "quote" ? "건명" : "계약명"}
                  <input
                    className="adm-input"
                    value={form.title}
                    maxLength={120}
                    placeholder={form.kind === "quote" ? "예: 회사 홈페이지 리뉴얼" : "예: 회사 홈페이지 리뉴얼"}
                    onChange={(e) => set("title", e.target.value)}
                  />
                </label>
                <label>
                  {form.kind === "quote" ? "견적일" : "계약일"}
                  <input className="adm-input adm-input-date" type="date" value={form.issue_date} required onChange={(e) => set("issue_date", e.target.value)} />
                </label>
                {form.kind === "quote" ? (
                  <label>
                    유효기간
                    <input className="adm-input adm-input-date" type="date" value={form.valid_until} onChange={(e) => set("valid_until", e.target.value)} />
                  </label>
                ) : (
                  <>
                    <label>
                      계약 시작
                      <input className="adm-input adm-input-date" type="date" value={form.term_start} onChange={(e) => set("term_start", e.target.value)} />
                    </label>
                    <label>
                      계약 종료
                      <input className="adm-input adm-input-date" type="date" value={form.term_end} onChange={(e) => set("term_end", e.target.value)} />
                    </label>
                  </>
                )}
                <label>
                  프로젝트 연결
                  <select className="adm-input" value={form.project_id} onChange={(e) => set("project_id", e.target.value)}>
                    <option value="">없음</option>
                    {clientProjects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            <section className="adm-card">
              <div className="adm-card-head">
                <h2>{form.kind === "quote" ? "품목" : "견적 내역 (별첨)"}</h2>
                <span className="adm-muted">부가세 10% 자동 계산</span>
              </div>
              <div className="adm-doc-items">
                {form.items.map((item, i) => (
                  <div className="adm-doc-item" key={item.key}>
                    <input
                      className="adm-input adm-doc-item-name"
                      value={item.name}
                      placeholder="품목 (예: 기획·디자인)"
                      maxLength={120}
                      aria-label={`${i + 1}번 품목`}
                      onChange={(e) => setItem(i, { name: e.target.value })}
                    />
                    <textarea
                      className="adm-input adm-doc-item-desc"
                      value={item.description}
                      placeholder="내용 (선택)"
                      maxLength={500}
                      rows={1}
                      aria-label={`${i + 1}번 내용`}
                      onChange={(e) => setItem(i, { description: e.target.value })}
                    />
                    <input className="adm-input adm-doc-num" inputMode="decimal" value={item.qty} aria-label="수량" onChange={(e) => setItem(i, { qty: e.target.value })} />
                    <input className="adm-input adm-doc-unit" value={item.unit} maxLength={10} aria-label="단위" onChange={(e) => setItem(i, { unit: e.target.value })} />
                    <input
                      className="adm-input adm-doc-price"
                      inputMode="numeric"
                      value={item.unit_price ? Number(num(item.unit_price)).toLocaleString("ko-KR") : ""}
                      placeholder="단가"
                      aria-label="단가"
                      onChange={(e) => setItem(i, { unit_price: e.target.value.replace(/[^\d]/g, "") })}
                    />
                    <span className="adm-doc-amount">{formatWon(itemAmount({ qty: num(item.qty), unit_price: num(item.unit_price) }))}</span>
                    <span className="adm-doc-item-tools">
                      <button type="button" className="adm-icon-btn" aria-label="위로" onClick={() => moveItem(i, -1)}>
                        <ArrowUp size={14} aria-hidden="true" />
                      </button>
                      <button type="button" className="adm-icon-btn" aria-label="아래로" onClick={() => moveItem(i, 1)}>
                        <ArrowDown size={14} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="adm-icon-btn"
                        aria-label="품목 삭제"
                        onClick={() => setForm((f) => ({ ...f, items: f.items.filter((_, j) => j !== i) }))}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                ))}
              </div>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setForm((f) => ({ ...f, items: [...f.items, blankItem()] }))}>
                <Plus size={14} aria-hidden="true" /> 품목 추가
              </button>
              <dl className="adm-doc-totals">
                <div>
                  <dt>공급가액</dt>
                  <dd>{formatWon(totals.subtotal)}</dd>
                </div>
                <div>
                  <dt>부가세 (10%)</dt>
                  <dd>{formatWon(totals.vat)}</dd>
                </div>
                <div className="is-total">
                  <dt>합계</dt>
                  <dd>
                    {formatWon(totals.total)}
                    <small>{koreanAmount(totals.total)}</small>
                  </dd>
                </div>
              </dl>
            </section>

            {form.kind === "quote" ? (
              <section className="adm-card">
                <h2 className="adm-card-title">조건</h2>
                <div className="adm-stack">
                  <div className="adm-label">
                    <div className="adm-doc-terms-head">
                      <label htmlFor="adm-doc-terms">결제 조건</label>
                      <select
                        className="adm-input adm-doc-plan"
                        aria-label="결제 조건 선택"
                        value={form.payment_plan}
                        onChange={(e) => {
                          const plan = e.target.value as PaymentPlan;
                          setForm((f) => ({
                            ...f,
                            payment_plan: plan,
                            payment_terms:
                              plan === "auto"
                                ? autoPaymentTerms(totals.subtotal)
                                : plan === "custom"
                                  ? termsOf(f)
                                  : PAYMENT_TERMS[Number(plan) as 100 | 70 | 50],
                          }));
                        }}
                      >
                        {(Object.keys(PAYMENT_PLAN_LABELS) as PaymentPlan[]).map((p) => (
                          <option key={p} value={p}>
                            {PAYMENT_PLAN_LABELS[p]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <textarea
                      id="adm-doc-terms"
                      className="adm-input"
                      rows={2}
                      maxLength={2000}
                      value={termsOf(form)}
                      onChange={(e) => setForm((f) => ({ ...f, payment_terms: e.target.value, payment_plan: "custom" }))}
                    />
                    <span className="adm-footnote">
                      {form.payment_plan === "auto"
                        ? `자동: 공급가(VAT 별도) ${formatWon(FULL_PREPAY_UNDER)} 미만이면 선금 100%, 이상이면 50/50. 금액이 바뀌면 따라 바뀌어요.`
                        : "계약서를 만들면 이 조건의 선금 비율이 계약서에 들어가요."}
                    </span>
                  </div>
                  <label className="adm-label">
                    비고
                    <textarea className="adm-input" rows={3} maxLength={4000} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
                  </label>
                </div>
              </section>
            ) : (
              <section className="adm-card">
                <div className="adm-card-head">
                  <h2>계약 조항</h2>
                  <button
                    type="button"
                    className="adm-btn adm-btn-sm"
                    onClick={() => {
                      if (form.body && !window.confirm("지금 조항을 지우고 기본 템플릿(아래 조건 반영)을 다시 넣을까요?")) return;
                      set("body", templateFor(form, settings));
                    }}
                  >
                    템플릿 다시 넣기
                  </button>
                </div>
                <p className="adm-alert adm-alert-muted">{CONTRACT_TEMPLATE_NOTE}</p>
                <div className="adm-form-grid adm-doc-options">
                  <label>
                    선금 비율 (%)
                    <input className="adm-input" inputMode="numeric" value={form.deposit_percent} onChange={(e) => set("deposit_percent", e.target.value.replace(/\D/g, "").slice(0, 3))} />
                  </label>
                  <label>
                    하자보수 기간 (개월)
                    <input className="adm-input" inputMode="numeric" value={form.warranty_months} onChange={(e) => set("warranty_months", e.target.value.replace(/\D/g, "").slice(0, 2))} />
                  </label>
                  <label className="adm-span-2">
                    관할 법원
                    <input className="adm-input" value={form.court} maxLength={40} onChange={(e) => set("court", e.target.value)} />
                  </label>
                </div>
                <p className="adm-footnote">
                  조건을 바꾸면 &lsquo;템플릿 다시 넣기&rsquo;로 조항에 반영돼요. 줄 맨 앞 <code>## </code>는 조 제목, <code>1. </code>은 항이에요.
                </p>
                <label className="adm-label">
                  본문
                  <textarea className="adm-input adm-doc-body" rows={24} maxLength={60000} value={form.body} onChange={(e) => set("body", e.target.value)} />
                </label>
              </section>
            )}
          </form>
        ) : (
          <div className="adm-stack-lg">
            <DocumentInfo doc={doc!} url={url} detail={detail.data} />
          </div>
        )}

        <aside className="adm-doc-preview" aria-label="미리보기">
          <DocumentPaper
            doc={paper}
            provider={provider}
            signatures={signatures}
            providerSeal={doc?.status === "draft" || !doc ? seal : null}
            url={url}
          />
          {editable && !seal && (
            <p className="adm-footnote">
              공급자 도장/서명이 아직 없어요. <AdminLink href="/admin/documents/settings">설정</AdminLink>에서 한 번 올려 두면 발송할 때 자동으로 찍혀요.
            </p>
          )}
        </aside>
      </div>
    </>
  );
}

function DocumentInfo({
  doc,
  url,
  detail,
}: {
  doc: DocumentRow;
  url: string | null;
  detail?: { audit: { role: string; signer_name: string; signer_title: string; signed_at: string; ip: string | null; user_agent: string | null; content_hash: string }[]; events: { id: string; created_at: string; kind: string; detail: unknown }[] };
}) {
  const eventLabels: Record<string, string> = {
    view: "열람",
    sign: "서명",
    sign_failed: "서명 실패",
    passcode: "비밀번호 오류",
    pdf: "PDF 다운로드",
    sent: "발송",
    void: "무효 처리",
    version: "새 버전",
  };
  return (
    <>
      {url && (
        <section className="adm-card">
          <h2 className="adm-card-title">고객에게 보낼 링크</h2>
          <SharePanel doc={doc} url={url} />
        </section>
      )}
      <section className="adm-card">
        <h2 className="adm-card-title">진행</h2>
        <dl className="adm-dl adm-dl-compact">
          <div>
            <dt>발송</dt>
            <dd>{doc.sent_at ? fmtDateTime(doc.sent_at) : "-"}</dd>
          </div>
          <div>
            <dt>처음 열람</dt>
            <dd>{doc.viewed_at ? fmtDateTime(doc.viewed_at) : "-"}</dd>
          </div>
          <div>
            <dt>열람 수</dt>
            <dd>{doc.view_count}회</dd>
          </div>
          <div>
            <dt>{doc.kind === "quote" ? "승인" : "서명"}</dt>
            <dd>{doc.signed_at ? fmtDateTime(doc.signed_at) : "-"}</dd>
          </div>
          {doc.voided_at && (
            <div>
              <dt>무효</dt>
              <dd>{fmtDateTime(doc.voided_at)}</dd>
            </div>
          )}
        </dl>
      </section>
      <section className="adm-card">
        <h2 className="adm-card-title">서명 기록</h2>
        {detail?.audit.length ? (
          <ul className="adm-doc-audit">
            {detail.audit.map((s) => (
              <li key={s.role}>
                <strong>{s.role === "client" ? "고객" : "공급자"}</strong> {s.signer_title} {s.signer_name}
                <span className="adm-muted">
                  {fmtDateTime(s.signed_at)}
                  {s.ip ? ` · IP ${s.ip}` : ""}
                </span>
                {s.user_agent && s.user_agent !== "admin" && <span className="adm-muted adm-break">{s.user_agent}</span>}
                <code className="adm-break">sha256 {s.content_hash}</code>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>아직 서명이 없어요.</Empty>
        )}
        {doc.content_hash && (
          <p className="adm-footnote adm-break">
            서명 시점 문서 해시 <code>{doc.content_hash}</code>
          </p>
        )}
      </section>
      <section className="adm-card">
        <h2 className="adm-card-title">기록</h2>
        {detail?.events.length ? (
          <ol className="adm-activity">
            {detail.events.slice(0, 40).map((e) => (
              <li key={e.id}>
                <time dateTime={e.created_at}>{fmtDateTime(e.created_at)}</time>
                <span>
                  {(e.kind === "sign_failed" && (e.detail as { reason?: string } | null)?.reason === "passcode"
                    ? eventLabels.passcode
                    : eventLabels[e.kind]) ?? e.kind}
                </span>
                <span className="adm-muted" />
              </li>
            ))}
          </ol>
        ) : (
          <Empty>기록이 아직 없어요.</Empty>
        )}
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Settings (provider info + seal)
// ---------------------------------------------------------------------------

export function DocumentSettingsView() {
  const docs = useDocuments();
  if (docs.error) return <p className="adm-alert" role="alert">{docs.error.message}</p>;
  if (docs.isPending || !docs.data) return <SkeletonRows rows={6} cols={2} />;
  return <Settings key={docs.data.settings.updated_at} settings={docs.data.settings} seal={docs.data.seal} />;
}

function Settings({ settings, seal }: { settings: DocumentSettingsRow; seal: string | null }) {
  const qc = useQueryClient();
  const { toast } = useAdmin();
  const pad = useRef<SignaturePadHandle>(null);
  const [hasInk, setHasInk] = useState(false);
  const [busy, startBusy] = useTransition();
  const refresh = () => qc.invalidateQueries({ queryKey: DOCS_KEY });

  const run = (fn: () => Promise<void>) =>
    startBusy(async () => {
      try {
        await fn();
      } catch (error) {
        toast((error as Error).message, "error");
      }
    });

  const uploadSeal = (dataUrl: string | null) =>
    run(async () => {
      const r = await saveSeal(dataUrl);
      if (!r.ok) throw new Error(r.error);
      await refresh();
      toast(dataUrl ? "도장/서명을 저장했어요. 다음 발송부터 찍혀요." : "도장/서명을 지웠어요.");
    });

  return (
    <>
      <PageHead title="문서 설정">
        <AdminLink className="adm-btn adm-btn-ghost" href="/admin/documents">
          목록
        </AdminLink>
      </PageHead>
      <div className="adm-detail">
        <section className="adm-card">
          <h2 className="adm-card-title">공급자 정보 (문서에 찍히는 PLUCK 정보)</h2>
          <form
            className="adm-form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const v = (k: string) => String(f.get(k) ?? "");
              run(async () => {
                const r = await saveSettings({
                  company_name: v("company_name"),
                  representative: v("representative"),
                  email: v("email"),
                  phone: v("phone"),
                  address: v("address"),
                  business_number: v("business_number"),
                  deposit_percent: v("deposit_percent"),
                  warranty_months: v("warranty_months"),
                  court: v("court"),
                  quote_valid_days: v("quote_valid_days"),
                });
                if (!r.ok) throw new Error(r.error);
                await refresh();
                toast("저장했어요. 이미 발송된 문서는 바뀌지 않아요.");
              });
            }}
          >
            <label>
              상호
              <input name="company_name" className="adm-input" defaultValue={settings.company_name} required maxLength={60} />
            </label>
            <label>
              대표자
              <input name="representative" className="adm-input" defaultValue={settings.representative} required maxLength={30} />
            </label>
            <label>
              이메일
              <input name="email" className="adm-input" defaultValue={settings.email} maxLength={120} />
            </label>
            <label>
              연락처
              <input name="phone" className="adm-input" defaultValue={settings.phone} maxLength={40} />
            </label>
            <label>
              사업자등록번호
              <input
                name="business_number"
                className="adm-input"
                defaultValue={settings.business_number}
                placeholder="000-00-00000"
                inputMode="numeric"
                maxLength={20}
              />
            </label>
            <label>
              주소
              <input name="address" className="adm-input" defaultValue={settings.address} maxLength={200} />
            </label>
            <label>
              기본 선금 비율 (%, 견적 없이 만드는 계약서)
              <input name="deposit_percent" className="adm-input" defaultValue={settings.deposit_percent} inputMode="numeric" />
            </label>
            <label>
              기본 하자보수 기간 (개월)
              <input name="warranty_months" className="adm-input" defaultValue={settings.warranty_months} inputMode="numeric" />
            </label>
            <label>
              기본 관할 법원
              <input name="court" className="adm-input" defaultValue={settings.court} maxLength={40} />
            </label>
            <label>
              견적 유효기간 (일)
              <input name="quote_valid_days" className="adm-input" defaultValue={settings.quote_valid_days} inputMode="numeric" />
            </label>
            <div className="adm-form-actions">
              <button className="adm-btn adm-btn-primary" disabled={busy}>
                저장
              </button>
            </div>
          </form>
          {!settings.business_number && (
            <p className="adm-footnote">사업자등록번호가 비어 있으면 문서의 해당 칸이 빈칸으로 나가요.</p>
          )}
        </section>

        <section className="adm-card">
          <h2 className="adm-card-title">도장 / 서명</h2>
          <div className="adm-stack">
            <div className="adm-doc-seal">
              {seal ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={seal} alt="현재 등록된 도장/서명" />
              ) : (
                <span className="adm-muted">등록된 도장/서명이 없어요.</span>
              )}
            </div>
            <p className="adm-muted">발송할 때 문서마다 복사돼 찍혀요. 바꿔도 이미 발송된 문서는 그대로예요.</p>
            <SignaturePad ref={pad} onChange={setHasInk} label="여기에 서명을 그려도 돼요" height={160} />
            <div className="adm-pair">
              <button
                type="button"
                className="adm-btn adm-btn-primary"
                disabled={!hasInk || busy}
                onClick={() => {
                  const png = pad.current?.toPng();
                  if (png) uploadSeal(png);
                }}
              >
                그린 서명 저장
              </button>
              <label className="adm-btn">
                도장 이미지 올리기
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  hidden
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (!file) return;
                    try {
                      uploadSeal(await toSealPng(file));
                    } catch (error) {
                      toast((error as Error).message, "error");
                    }
                  }}
                />
              </label>
              {seal && (
                <button type="button" className="adm-btn" disabled={busy} onClick={() => uploadSeal(null)}>
                  지우기
                </button>
              )}
            </div>
            <p className="adm-footnote">도장 사진은 흰 배경 그대로 올려도 돼요(문서에서 배경이 비쳐 보이게 합성돼요). PNG로 바꿔 300KB 이하로 줄여서 저장해요.</p>
          </div>
        </section>
      </div>
    </>
  );
}

/** Any PNG/JPEG → PNG, longest side ≤ 600px, < 300KB. */
async function toSealPng(file: File): Promise<string> {
  if (file.size > 8 * 1024 * 1024) throw new Error("8MB 이하 이미지만 올릴 수 있어요.");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("이미지를 읽지 못했어요."));
      el.src = url;
    });
    for (const max of [600, 420, 300]) {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(50, Math.round(img.width * scale));
      canvas.height = Math.max(20, Math.round(img.height * scale));
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      const png = canvas.toDataURL("image/png");
      if ((png.length - 22) * 0.75 < 290 * 1024) return png;
    }
    throw new Error("이미지를 300KB 이하로 줄이지 못했어요. 더 작은 이미지를 써 주세요.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
