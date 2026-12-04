"use client";

import { useMemo, useRef, useState, useTransition } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Copy, Plus, Trash2 } from "lucide-react";
import { DocumentPaper, type PaperDoc } from "@/components/documents/paper";
import { QrSvg } from "@/components/documents/qr";
import { RichEditor } from "@/components/documents/rich-editor";
import { RevisionDiff, RevisionHistory, type RevisionItem } from "@/components/documents/revisions";
import { SignaturePad, type SignaturePadHandle } from "@/components/documents/signature-pad";
import {
  addDays,
  autoPaymentTerms,
  bankAccountText,
  computeTotals,
  DEFAULT_PROVIDER,
  documentNumber,
  businessDigits,
  documentPasscode,
  passcodeHint,
  passcodeKind,
  formatWon,
  FULL_PREPAY_UNDER,
  itemAmount,
  kindLabels,
  longDate,
  koreanAmount,
  PAYMENT_PLAN_LABELS,
  PAYMENT_TERMS,
  planOf,
  PROVIDER_FILE_KINDS,
  PROVIDER_FILE_LABELS,
  quoteTermsText,
  shareMessage,
  statusLabel,
  todayKst,
  WARRANTY_TOKEN,
  type PaymentPlan,
  type ProviderFileKind,
} from "@/lib/documents/format";
import {
  ANNEX_MAX,
  ANNEX_PRESET_LABELS,
  annexHeading,
  annexQuoteFrom,
  approvedOption,
  isMultiOption,
  listTotalLabel,
  listTotalValue,
  newAnnexId,
  optionLetter,
  optionsOf,
  priceOption,
  ANNEX_TEXT_PRESETS,
  withRo,
  type AnnexPreset,
} from "@/lib/documents/options";
import { annexMentions } from "@/lib/documents/rich";
import {
  buildContract,
  CONTRACT_TEMPLATE_NOTE,
  CONTRACT_TEMPLATES,
  DEFAULT_TEMPLATE,
  TEMPLATE_KEYS,
  templateKeyOf,
  type ContractTemplateKey,
  type ContractTemplateInput,
} from "@/lib/documents/template";
import { matches } from "@/lib/crm/derive";
import { SITE_URL } from "@/lib/site";
import {
  DOCUMENT_STATUSES,
  type DocumentAnnex,
  type DocumentKind,
  type DocumentProvider,
  type DocumentRow,
  type DocumentSettingsRow,
  type DocumentStatus,
} from "@/lib/supabase/types";
import {
  contractFromQuote,
  decideDocumentRevision,
  archiveDocument,
  deleteDocument,
  duplicateDocument,
  loadDocumentDetail,
  loadDocuments,
  newVersion,
  proposeDocumentRevision,
  saveDraft,
  saveProviderFile,
  saveSeal,
  saveSettings,
  sendDocument,
  voidDocument,
  type DraftInput,
} from "./documents-actions";
import { compare } from "./hooks";
import { projectFromContract } from "./projects-actions";
import { navigate, upsertRow, useAdmin, useTable } from "./store";
import { AdminLink, DocumentBadge, Empty, fmtDate, fmtDateTime, PageHead, Section, SkeletonRows, SortTh, Toolbar } from "./ui";

const DOCS_KEY = ["documents"] as const;

export function useDocuments() {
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
  const [showArchived, setShowArchived] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "created_at", dir: -1 });
  const onSort = (key: SortKey) =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));

  const everything = useMemo(() => docs.data?.documents ?? [], [docs.data]);
  const archivedCount = useMemo(() => everything.filter((d) => d.archived_at).length, [everything]);
  // 숨긴 문서(0012 archived_at)는 '숨긴 문서' 를 켰을 때만 보인다.
  const all = useMemo(
    () => everything.filter((d) => (showArchived ? Boolean(d.archived_at) : !d.archived_at)),
    [everything, showArchived],
  );
  const byKind = useMemo(() => all.filter((d) => !kind || d.kind === kind), [all, kind]);
  const counts = useMemo(() => {
    const c: Partial<Record<DocumentStatus, number>> = {};
    for (const d of byKind) c[d.status] = (c[d.status] ?? 0) + 1;
    return c;
  }, [byKind]);
  const rows = useMemo(() => {
    const value = (d: DocumentRow) =>
      sort.key === "customer"
        ? d.recipient_company || d.recipient_name
        : sort.key === "total"
          ? listTotalValue(d)
          : d[sort.key];
    return byKind
      .filter((d) => !status || d.status === status)
      .filter((d) => matches(q.trim(), d.number, d.title, d.recipient_company, d.recipient_name))
      .sort((a, b) => sort.dir * compare(value(a), value(b)));
  }, [byKind, status, q, sort]);

  return (
    <>
      <PageHead title="견적서·계약서">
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
      <Toolbar
        end={
          <input
            className="adm-input adm-search-input"
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="번호, 건명, 고객 검색  ( / )"
            aria-label="문서 검색"
            data-admin-search
          />
        }
      >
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
        {(archivedCount > 0 || showArchived) && (
          <nav className="adm-tabs" aria-label="숨긴 문서">
            <button type="button" aria-current={showArchived ? "page" : undefined} onClick={() => setShowArchived((v) => !v)}>
              숨긴 문서 <span className="adm-count">{archivedCount}</span>
            </button>
          </nav>
        )}
      </Toolbar>

      {docs.error ? (
        <p className="adm-alert" role="alert">
          {docs.error.message}
        </p>
      ) : docs.isPending ? (
        <SkeletonRows cols={6} />
      ) : rows.length ? (
        <div className="adm-table-wrap">
          <table className="adm-table adm-table-dense adm-table-cards">
            <thead>
              <tr>
                <SortTh label="번호" k="number" sort={sort} onSort={onSort} />
                <SortTh label="고객 · 건명" k="customer" sort={sort} onSort={onSort} />
                <SortTh label="합계" k="total" sort={sort} onSort={onSort} className="adm-num" />
                <th scope="col">상태</th>
                <th scope="col" className="adm-num">열람</th>
                <SortTh label="발행일" k="issue_date" sort={sort} onSort={onSort} />
                <th scope="col">
                  <span className="sr-only">작업</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id}>
                  <td className="adm-nowrap adm-cell-main">
                    <AdminLink href={`/admin/documents/${d.id}`} className="adm-strong-link">
                      {documentNumber(d.number, d.version)}
                    </AdminLink>
                    <span className="adm-sub">{kindLabels[d.kind]}</span>
                  </td>
                  <td data-label="고객 · 건명">
                    <span>
                      {d.recipient_company || d.recipient_name || "-"}
                      <span className="adm-sub">{d.title || "건명 없음"}</span>
                    </span>
                  </td>
                  <td className="adm-num adm-nowrap" data-label="합계">
                    {listTotalLabel(d)}
                    {isMultiOption(d) && (
                      <span className="adm-sub">
                        {d.selected_option ? `${d.selected_option.name} 승인` : `${optionsOf(d).length}개 안`}
                      </span>
                    )}
                  </td>
                  <td data-label="상태">
                    <DocumentBadge kind={d.kind} status={d.status} />
                  </td>
                  <td className="adm-num" data-label="열람">{d.view_count || "-"}</td>
                  <td className="adm-nowrap adm-muted" data-label="발행일">{fmtDate(d.issue_date)}</td>
                  <td className="adm-nowrap">
                    <span className="adm-inline-actions">
                      <DuplicateButton doc={d} compact />
                      <RemoveButton doc={d} compact />
                    </span>
                  </td>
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

/**
 * 삭제(서명 안 된 문서) / 숨기기(서명된 문서) — 0012. 보낸 문서를 지우면 고객 링크도 열리지 않는다.
 */
function RemoveButton({ doc, compact = false, onDone }: { doc: DocumentRow; compact?: boolean; onDone?: () => void }) {
  const qc = useQueryClient();
  const { toast } = useAdmin();
  const [busy, start] = useTransition();
  const label = documentNumber(doc.number, doc.version);
  const signed = Boolean(doc.signed_at) || doc.status === "signed";
  const cls = compact ? "adm-btn adm-btn-sm adm-btn-ghost" : "adm-btn adm-btn-danger";
  if (signed || doc.archived_at) {
    const archived = Boolean(doc.archived_at);
    return (
      <button
        type="button"
        className={compact ? "adm-btn adm-btn-sm adm-btn-ghost" : "adm-btn"}
        disabled={busy}
        title={archived ? "목록에 다시 보이게 해요" : "서명된 문서는 지우지 않고 목록에서만 숨겨요"}
        aria-label={`${label} ${archived ? "다시 보이기" : "목록에서 숨기기"}`}
        onClick={() =>
          start(async () => {
            const r = await archiveDocument(doc.id, !archived);
            if (!r.ok) {
              toast(r.error, "error");
              return;
            }
            await qc.invalidateQueries({ queryKey: DOCS_KEY });
            toast(archived ? `${label} 을 다시 보이게 했어요.` : `${label} 을 목록에서 숨겼어요. '숨긴 문서'에서 볼 수 있어요.`);
            onDone?.();
          })
        }
      >
        {archived ? "다시 보이기" : compact ? "숨기기" : "목록에서 숨기기"}
      </button>
    );
  }
  return (
    <button
      type="button"
      className={cls}
      disabled={busy}
      aria-label={`${label} 삭제`}
      onClick={() =>
        start(async () => {
          const sent = doc.status !== "draft";
          const ok = window.confirm(
            sent
              ? `${label} 을 삭제할까요?
고객에게 보낸 링크도 더 이상 열리지 않아요. 되돌릴 수 없어요.`
              : `${label} 을 삭제할까요? 되돌릴 수 없어요.`,
          );
          if (!ok) return;
          const r = await deleteDocument(doc.id);
          if (!r.ok) {
            toast(r.error, "error");
            return;
          }
          await qc.invalidateQueries({ queryKey: DOCS_KEY });
          toast(`${label} 을 삭제했어요.`);
          onDone?.();
        })
      }
    >
      <Trash2 size={14} aria-hidden="true" /> 삭제
    </button>
  );
}

/** "복사해서 새로 작성": new draft (new number, today) → opens its editor. */
function DuplicateButton({ doc, compact = false }: { doc: DocumentRow; compact?: boolean }) {
  const qc = useQueryClient();
  const { toast } = useAdmin();
  const [busy, start] = useTransition();
  return (
    <button
      type="button"
      className={compact ? "adm-btn adm-btn-sm adm-btn-ghost" : "adm-btn"}
      disabled={busy}
      title="같은 고객·내용으로 새 작성 중 문서를 만들어요 (서명·발송 기록은 복사 안 함)"
      aria-label={`${documentNumber(doc.number, doc.version)} 복사해서 새로 작성`}
      onClick={() =>
        start(async () => {
          const r = await duplicateDocument(doc.id);
          if (!r.ok) {
            toast(r.error, "error");
            return;
          }
          await qc.invalidateQueries({ queryKey: DOCS_KEY });
          navigate(`/admin/documents/${r.doc.id}`);
          toast(`${documentNumber(r.doc.number, r.doc.version)} 으로 복사했어요. 고쳐서 발송하세요.`);
        })
      }
    >
      <Copy size={14} aria-hidden="true" /> {compact ? "복사" : "복사해서 새로 작성"}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Editor / detail
// ---------------------------------------------------------------------------

type FormItem = { key: string; name: string; description: string; qty: string; unit: string; unit_price: string };

/** One 안 of a quote. A single-option quote (and every contract) has exactly one. */
type FormVariant = {
  key: string;
  id: string;
  name: string;
  summary: string;
  items: FormItem[];
  /** 결제 조건 select. "auto" = text follows this option's 공급가 (500만원 rule). */
  payment_plan: PaymentPlan;
  payment_terms: string;
  /** 0013 이 안의 예상 기간 (안별 견적만, 비면 견적서 전체 예상 기간). */
  duration: string;
};

type FormAnnex = {
  key: string;
  id: string;
  title: string;
  kind: DocumentAnnex["kind"];
  body: string;
  /** kind quote: the source quote (null = this contract's own 견적 내역) and its 안. */
  quote_id: string | null;
  option_id: string | null;
};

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
  recipient_business_number: string;
  recipient_address: string;
  issue_date: string;
  valid_until: string;
  /** Quote (0013): 예상 기간 → options.duration. */
  duration: string;
  term_start: string;
  term_end: string;
  variants: FormVariant[];
  /** Index of the 안 being edited. */
  active: number;
  notes: string;
  body: string;
  annexes: FormAnnex[];
  deposit_percent: string;
  warranty_months: string;
  court: string;
  quote_option: { id: string; name: string } | null;
  /** Contract template (options.template) + its own inputs, kept so 템플릿 다시 넣기 reuses them. */
  template: ContractTemplateKey;
  design_rounds: string;
  monthly_fee: string;
  included_hours: string;
  original_contract: string;
  original_date: string;
};

let seq = 0;
const key = () => `i${++seq}`;
const blankItem = (): FormItem => ({ key: key(), name: "", description: "", qty: "1", unit: "식", unit_price: "" });
const variantId = () => newAnnexId();

function formItems(items: DocumentRow["items"]): FormItem[] {
  return items.map((i) => ({
    key: key(),
    name: i.name,
    description: i.description,
    qty: String(i.qty),
    unit: i.unit,
    unit_price: String(i.unit_price),
  }));
}

function formFrom(doc: DocumentRow): Form {
  const variants: FormVariant[] = isMultiOption(doc)
    ? optionsOf(doc).map((o) => ({
        key: key(),
        id: o.id,
        name: o.name,
        summary: o.summary,
        items: formItems(o.items),
        payment_plan: planOf(o.payment_terms, o.subtotal, o.payment_plan),
        payment_terms: o.payment_terms,
        duration: o.duration ?? "",
      }))
    : [
        {
          key: key(),
          id: variantId(),
          name: "",
          summary: "",
          items: formItems(doc.items),
          payment_plan:
            doc.kind === "quote" ? planOf(doc.payment_terms, doc.subtotal, doc.options.payment_plan) : "custom",
          payment_terms: doc.payment_terms,
          duration: "",
        },
      ];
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
    recipient_business_number: doc.recipient_business_number ?? "",
    recipient_address: doc.recipient_address,
    issue_date: doc.issue_date,
    valid_until: doc.valid_until ?? "",
    duration: doc.options.duration ?? "",
    term_start: doc.term_start ?? "",
    term_end: doc.term_end ?? "",
    variants,
    active: 0,
    notes: doc.notes,
    body: doc.body,
    annexes: doc.annexes.map((a) => ({
      key: key(),
      id: a.id,
      title: a.title,
      kind: a.kind,
      body: a.body,
      quote_id: a.quote?.quote_id ?? null,
      option_id: a.quote?.option_id ?? null,
    })),
    deposit_percent: String(doc.options.deposit_percent ?? 50),
    warranty_months: String(doc.options.warranty_months ?? 3),
    court: doc.options.court ?? "서울중앙지방법원",
    quote_option: doc.options.quote_option ?? null,
    template: templateKeyOf(doc.options.template),
    design_rounds: String(doc.options.design_rounds ?? 2),
    monthly_fee: doc.options.monthly_fee ? String(doc.options.monthly_fee) : "",
    included_hours: String(doc.options.included_hours ?? 8),
    original_contract: doc.options.original_contract ?? "",
    original_date: doc.options.original_date ?? "",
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
    recipient_business_number: "",
    recipient_address: "",
    issue_date: today,
    valid_until: kind === "quote" ? addDays(today, settings.quote_valid_days) : "",
    duration: "",
    term_start: "",
    term_end: "",
    variants: [
      {
        key: key(),
        id: variantId(),
        name: "",
        summary: "",
        items: [blankItem()],
        payment_plan: kind === "quote" ? "auto" : "custom",
        payment_terms: kind === "quote" ? autoPaymentTerms(0) : "",
        duration: "",
      },
    ],
    active: 0,
    // 0013: a new quote starts with the 기본 견적 조건 from settings (하자보수 = settings months).
    notes: kind === "quote" ? quoteTermsText(settings.quote_terms, settings.warranty_months) : "",
    body: "",
    annexes: [],
    deposit_percent: String(deposit),
    warranty_months: String(settings.warranty_months),
    court: settings.court,
    quote_option: null,
    template: DEFAULT_TEMPLATE,
    design_rounds: "2",
    monthly_fee: "",
    included_hours: "8",
    original_contract: "",
    original_date: "",
  };
  if (kind === "contract") form.body = templateFor(form, settings);
  return form;
}

const num = (v: string) => {
  const n = Number(String(v).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};

function itemsOf(variant: FormVariant) {
  return variant.items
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

/** The terms as saved: in "auto" mode they always follow the option's current 공급가. */
function termsOf(kind: DocumentKind, variant: FormVariant) {
  if (kind !== "quote") return variant.payment_terms;
  return variant.payment_plan === "auto"
    ? autoPaymentTerms(computeTotals(itemsOf(variant)).subtotal)
    : variant.payment_terms;
}

const isMultiForm = (form: Form) => form.kind === "quote" && form.variants.length >= 2;

/** Priced options exactly as the server will store them (preview + totals). */
function pricedOptions(form: Form) {
  return form.variants.map((v, i) =>
    priceOption({
      id: v.id,
      name: v.name.trim() || optionLetter(i),
      summary: v.summary.trim(),
      items: itemsOf(v),
      payment_plan: v.payment_plan,
      payment_terms: termsOf(form.kind, v),
      duration: v.duration,
    }),
  );
}

function templateInput(form: Form, settings: DocumentSettingsRow): ContractTemplateInput {
  const totals = computeTotals(itemsOf(form.variants[0]));
  return {
    providerName: settings.company_name || DEFAULT_PROVIDER.company_name,
    clientName: form.recipient_company || form.recipient_name,
    title: form.title,
    total: totals.total,
    depositPercent: num(form.deposit_percent),
    warrantyMonths: num(form.warranty_months),
    court: form.court,
    termStart: form.term_start || null,
    termEnd: form.term_end || null,
    bankAccount: bankAccountText(settings),
    designRounds: num(form.design_rounds),
    monthlyFee: num(form.monthly_fee),
    includedHours: num(form.included_hours),
    originalContract: form.original_contract,
    originalDate: form.original_date || null,
  };
}

function templateFor(form: Form, settings: DocumentSettingsRow, key: ContractTemplateKey = form.template) {
  return buildContract(key, templateInput(form, settings)).body;
}

/** "변수 넣기": today's form values, inserted as plain text (no placeholders are stored). */
function editorVariables(form: Form, settings: DocumentSettingsRow) {
  const t = templateInput(form, settings);
  const term = t.termStart && t.termEnd ? `${longDate(t.termStart)}부터 ${longDate(t.termEnd)}까지` : "";
  return [
    { label: "갑 (고객)", value: t.clientName },
    { label: "을 (공급자)", value: t.providerName },
    { label: "계약명", value: t.title },
    { label: "계약 금액", value: t.total ? `${koreanAmount(t.total)}(${formatWon(t.total)}, 부가가치세 포함)` : "" },
    { label: "계약 기간", value: term },
    { label: "착수일", value: longDate(t.termStart) },
    { label: "납품일", value: longDate(t.termEnd) },
    { label: "선금 비율", value: form.deposit_percent ? `${num(form.deposit_percent)}%` : "" },
    { label: "하자보수 기간", value: t.warrantyMonths ? `${t.warrantyMonths}개월` : "" },
    { label: "관할 법원", value: t.court },
    { label: "입금 계좌", value: t.bankAccount ?? "" },
    { label: "오늘 날짜", value: longDate(todayKst()) },
  ];
}

const draftItems = (v: FormVariant) =>
  itemsOf(v).map((i) => ({
    name: i.name,
    description: i.description,
    qty: i.qty,
    unit: i.unit,
    unit_price: i.unit_price,
  }));

function toInput(form: Form, id: string | null): DraftInput {
  const first = form.variants[0];
  const multi = isMultiForm(form);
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
    recipient_business_number: form.recipient_business_number,
    recipient_address: form.recipient_address,
    issue_date: form.issue_date,
    valid_until: form.kind === "quote" ? form.valid_until || null : null,
    term_start: form.term_start || null,
    term_end: form.term_end || null,
    items: draftItems(first),
    quote_options: multi
      ? form.variants.map((v, i) => ({
          id: v.id,
          name: v.name.trim() || optionLetter(i),
          summary: v.summary,
          items: draftItems(v),
          payment_plan: v.payment_plan,
          payment_terms: termsOf(form.kind, v),
          duration: v.duration.trim(),
        }))
      : null,
    notes: form.notes,
    payment_terms: termsOf(form.kind, first),
    body: form.kind === "contract" ? form.body : "",
    annexes:
      form.kind === "contract"
        ? form.annexes.map((a) => ({
            id: a.id,
            title: a.title,
            kind: a.kind,
            body: a.body,
            quote: a.kind === "quote" ? { quote_id: a.quote_id, option_id: a.option_id } : null,
          }))
        : [],
    options:
      form.kind === "contract"
        ? {
            deposit_percent: num(form.deposit_percent),
            warranty_months: num(form.warranty_months),
            court: form.court,
            quote_option: form.quote_option,
            template: form.template,
            design_rounds: num(form.design_rounds),
            monthly_fee: num(form.monthly_fee),
            included_hours: num(form.included_hours),
            original_contract: form.original_contract.trim(),
            original_date: form.original_date || null,
          }
        : { payment_plan: first.payment_plan, duration: form.duration.trim() },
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
    // Same as the server's providerFromSettings (0011): empty → not in the snapshot.
    ...(settings.bank_name ? { bank_name: settings.bank_name } : {}),
    ...(settings.bank_account ? { bank_account: settings.bank_account } : {}),
    ...(settings.bank_holder ? { bank_holder: settings.bank_holder } : {}),
    ...(settings.business_type ? { business_type: settings.business_type } : {}),
    ...(settings.business_item ? { business_item: settings.business_item } : {}),
  };
}

const providerFileUrl = (kind: ProviderFileKind, inline = false) =>
  `/api/documents/provider-files/${kind}${inline ? "?inline" : ""}`;

const providerFilePath = (settings: DocumentSettingsRow, kind: ProviderFileKind) =>
  kind === "business-cert" ? settings.business_cert_path : settings.bankbook_path;

function paperFromForm(form: Form, doc: DocumentRow | null, all: DocumentRow[]): PaperDoc {
  // A sent/signed document shows exactly what was stored (frozen), never the form.
  if (doc && doc.status !== "draft") return doc;
  const items = itemsOf(form.variants[0]);
  const totals = computeTotals(items);
  const multi = isMultiForm(form);
  const self = {
    ...(doc ?? {}),
    kind: form.kind,
    id: doc?.id ?? "",
    number: doc?.number ?? null,
    version: doc?.version ?? 1,
    title: form.title,
    items,
    ...totals,
    payment_terms: "",
    quote_options: null,
    selected_option: null,
  } as DocumentRow;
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
    recipient_business_number: form.recipient_business_number,
    recipient_address: form.recipient_address,
    issue_date: form.issue_date,
    valid_until: form.valid_until || null,
    term_start: form.term_start || null,
    term_end: form.term_end || null,
    items,
    ...totals,
    notes: form.notes,
    payment_terms: termsOf(form.kind, form.variants[0]),
    body: form.body,
    options: form.kind === "contract" ? { template: form.template } : { duration: form.duration.trim() || undefined },
    quote_options: multi ? pricedOptions(form) : null,
    selected_option: null,
    annexes:
      form.kind === "contract"
        ? form.annexes.map((a) => {
            const source = a.kind === "quote" ? (a.quote_id ? all.find((d) => d.id === a.quote_id) : self) : null;
            return {
              id: a.id,
              title: a.title,
              kind: a.kind,
              body: a.body,
              quote: source ? annexQuoteFrom(source, a.option_id) : null,
            };
          })
        : [],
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

/** Link + QR + 열람 비밀번호 (견적서: 사업자등록번호 / 그 외: 보낸 날짜) + a copy button for the ready message. */
function SharePanel({ doc, url }: { doc: DocumentRow; url: string }) {
  const { toast } = useAdmin();
  const code = documentPasscode(doc);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareMessage(doc, url));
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
          받는 분은 링크(또는 출력물 QR)를 열고 비밀번호 = {passcodeHint(doc)}를 입력해야 문서를 볼 수 있어요. 받는 사람에게만 보내 주세요.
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
  // The 안 being edited (the only one for single-option quotes and contracts).
  const active = Math.min(form.active, form.variants.length - 1);
  const variant = form.variants[active];
  const setVariant = (patch: Partial<FormVariant> | ((v: FormVariant) => Partial<FormVariant>)) =>
    setForm((f) => {
      const i = Math.min(f.active, f.variants.length - 1);
      return {
        ...f,
        variants: f.variants.map((v, j) => (j === i ? { ...v, ...(typeof patch === "function" ? patch(v) : patch) } : v)),
      };
    });
  const setItems = (fn: (items: FormItem[]) => FormItem[]) => setVariant((v) => ({ items: fn(v.items) }));
  const setItem = (i: number, patch: Partial<FormItem>) =>
    setItems((items) => items.map((it, j) => (j === i ? { ...it, ...patch } : it)));
  const moveItem = (i: number, d: -1 | 1) =>
    setItems((items) => {
      const next = [...items];
      const j = i + d;
      if (j < 0 || j >= next.length) return items;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  const multi = isMultiForm(form);

  const items = itemsOf(variant);
  const totals = computeTotals(items);
  const provider = doc?.provider ?? providerFrom(settings);
  const paper = paperFromForm(form, doc, all);
  const [pickOption, setPickOption] = useState(false);
  const signatures = detail.data?.signatures ?? [];
  const url = doc && doc.status !== "draft" ? docUrl(doc.public_token) : null;
  const quote = doc?.quote_id ? all.find((d) => d.id === doc.quote_id) : form.quote_id ? all.find((d) => d.id === form.quote_id) : null;
  const contracts = doc?.kind === "quote" ? all.filter((d) => d.quote_id === doc.id) : [];
  const successor = doc?.superseded_by ? all.find((d) => d.id === doc.superseded_by) : null;
  const predecessor = doc?.supersedes_id ? all.find((d) => d.id === doc.supersedes_id) : null;
  const clientProjects = (projects.data ?? []).filter((p) => !form.client_id || p.client_id === form.client_id);
  const linkedProject = doc?.project_id ? (projects.data ?? []).find((p) => p.id === doc.project_id) : undefined;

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
        `발송하면 링크와 QR이 만들어지고, 이후에는 내용을 고칠 수 없어요(고치려면 새 버전).\n메일이나 문자는 보내지 않아요. 링크를 직접 전달해 주세요.\n\n받는 분은 열람 비밀번호 = ${(() => {
          const pd = { kind: form.kind, sent_at: new Date().toISOString(), issue_date: form.issue_date, recipient_business_number: form.recipient_business_number, recipient_phone: form.recipient_phone };
          return `${passcodeHint(pd)}(${documentPasscode(pd)})`;
        })()}를 입력해야 열 수 있어요.\n\n발송할까요?`,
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
      await navigator.clipboard.writeText(shareMessage(doc, url));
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

  const doContract = (optionId?: string) =>
    run(async () => {
      if (!doc) return;
      // Multi-option quote that isn't approved yet: ask which 안 first.
      if (isMultiOption(doc) && !approvedOption(doc) && !optionId) {
        setPickOption(true);
        return;
      }
      setPickOption(false);
      const r = await contractFromQuote(doc.id, optionId ?? null);
      if (!r.ok) throw new Error(r.error);
      await refresh();
      navigate(`/admin/documents/${r.doc.id}`);
      toast("계약서 초안을 만들었어요. 조항을 검토해 주세요.");
    });

  // 0010: a signed contract opens (or first creates) its project — same sync as signing.
  const doProject = () =>
    run(async () => {
      if (!doc) return;
      const r = await projectFromContract(doc.id);
      if (!r.ok) throw new Error(r.error);
      upsertRow(qc, "projects", r.project);
      if (r.client) upsertRow(qc, "clients", r.client);
      for (const pay of r.payments) upsertRow(qc, "payments", pay);
      await refresh();
      navigate(`/admin/projects/${r.project.id}`);
      toast(r.created ? "프로젝트를 만들었어요. 일정·결제가 계약서대로 들어갔어요." : r.applied ? "계약 내용을 프로젝트에 반영했어요." : "프로젝트를 열었어요.");
    });

  const pdfHref = doc ? `/api/documents/${doc.id}/pdf` : null;
  const title = doc ? `${kindLabels[doc.kind]} ${documentNumber(doc.number, doc.version)}` : `새 ${kindLabels[kind]}`;

  return (
    <>
      <PageHead title={title} meta={doc && <DocumentBadge kind={doc.kind} status={doc.status} />}>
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
          <button type="button" className="adm-btn" onClick={() => doContract()} disabled={busy}>
            계약서 만들기
          </button>
        )}
        {doc?.kind === "contract" && doc.status === "signed" && (
          <button type="button" className="adm-btn adm-btn-primary" onClick={doProject} disabled={busy}>
            {doc.project_id ? "프로젝트 열기" : "프로젝트 만들기"}
          </button>
        )}
        {doc && <DuplicateButton doc={doc} />}
        {doc && doc.status !== "draft" && !doc.superseded_by && (
          <button type="button" className="adm-btn" onClick={doVersion} disabled={busy}>
            새 버전 만들기
          </button>
        )}
        {doc && doc.status !== "void" && doc.status !== "draft" && (
          <button type="button" className="adm-btn adm-btn-danger" onClick={doVoid} disabled={busy}>
            무효 처리
          </button>
        )}
        {doc && <RemoveButton doc={doc} onDone={() => (doc.signed_at || doc.archived_at ? refresh() : navigate("/admin/documents"))} />}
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

      {(successor || predecessor || quote || contracts.length > 0 || linkedProject) && (
        <p className="adm-note adm-doc-links">
          {linkedProject && (
            <>
              프로젝트 <AdminLink href={`/admin/projects/${linkedProject.id}`}>{linkedProject.name}</AdminLink>
            </>
          )}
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

      {pickOption && doc && (
        <div className="adm-card adm-doc-pick" role="dialog" aria-label="계약서를 만들 안 선택">
          <p>
            아직 승인 전인 안별 견적이에요. <strong>어느 안으로 계약서를 만들까요?</strong> 선금 비율은 그 안의 공급가 기준으로 정해져요.
          </p>
          <div className="adm-pair">
            {optionsOf(doc).map((o) => (
              <button key={o.id} type="button" className="adm-btn adm-btn-primary" disabled={busy} onClick={() => doContract(o.id)}>
                {withRo(o.name)} 만들기 · {formatWon(o.total)}
              </button>
            ))}
            <button type="button" className="adm-btn adm-btn-ghost" onClick={() => setPickOption(false)}>
              취소
            </button>
          </div>
        </div>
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
            <Section title="받는 곳">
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
                    {(clients.data ?? []).filter((c) => !c.hidden_at || c.id === form.client_id).map((c) => (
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
                <label className="adm-span-2">
                  사업자등록번호
                  <input
                    className="adm-input"
                    value={form.recipient_business_number}
                    maxLength={20}
                    inputMode="numeric"
                    placeholder="000-00-00000"
                    onChange={(e) => set("recipient_business_number", e.target.value)}
                  />
                  <span className="adm-muted">
                    {form.kind === "contract"
                      ? passcodeKind({ kind: "contract", sent_at: null, issue_date: form.issue_date, recipient_business_number: form.recipient_business_number, recipient_phone: form.recipient_phone }) === "contract"
                        ? "계약서의 갑(발주자) 칸에 들어가요. 열람 비밀번호는 이 번호 앞 3자리 + 연락처 끝 4자리예요."
                        : "계약서의 갑(발주자) 칸에 들어가요. 사업자번호와 연락처를 둘 다 넣으면 열람 비밀번호가 '사업자번호 앞 3자리 + 연락처 끝 4자리'가 돼요(없으면 보낸 날짜 8자리)."
                      : businessDigits(form.recipient_business_number)
                        ? "열람 비밀번호가 이 사업자등록번호 10자리가 돼요."
                        : "입력하면 열람 비밀번호가 사업자등록번호가 돼요. 비워 두면 보낸 날짜 8자리예요."}
                  </span>
                </label>
                {form.kind === "contract" && (
                  <label className="adm-span-2">
                    주소
                    <input className="adm-input" value={form.recipient_address} maxLength={200} onChange={(e) => set("recipient_address", e.target.value)} />
                  </label>
                )}
              </div>
            </Section>

            <Section title="문서">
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
                  <>
                    <label>
                      유효기간
                      <input className="adm-input adm-input-date" type="date" value={form.valid_until} onChange={(e) => set("valid_until", e.target.value)} />
                    </label>
                    <label>
                      예상 기간
                      <input
                        className="adm-input"
                        value={form.duration}
                        maxLength={60}
                        placeholder="예: 착수 후 약 3개월"
                        data-testid="quote-duration"
                        onChange={(e) => set("duration", e.target.value)}
                      />
                    </label>
                  </>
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
            </Section>

            {form.kind === "quote" && (
              <OptionsBar
                form={form}
                setForm={setForm}
                totals={pricedOptions(form).map((o) => o.total)}
              />
            )}

            <section className="adm-card">
              <div className="adm-card-head">
                <h2>
                  {form.kind === "quote"
                    ? multi
                      ? `품목 · ${variant.name.trim() || optionLetter(active)}`
                      : "품목"
                    : form.annexes.length
                      ? "계약 금액 내역"
                      : "견적 내역 (별첨)"}
                </h2>
                <span className="adm-muted">부가세 10% 자동 계산</span>
              </div>
              <div className="adm-doc-items">
                {variant.items.map((item, i) => (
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
                        onClick={() => setItems((list) => list.filter((_, j) => j !== i))}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                      </button>
                    </span>
                  </div>
                ))}
              </div>
              <button type="button" className="adm-btn adm-btn-sm" onClick={() => setItems((list) => [...list, blankItem()])}>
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
              <Section title="조건">
                <div className="adm-stack">
                  <div className="adm-label">
                    <div className="adm-doc-terms-head">
                      <label htmlFor="adm-doc-terms">
                        결제 조건{multi ? ` · ${variant.name.trim() || optionLetter(active)}` : ""}
                      </label>
                      <select
                        className="adm-input adm-doc-plan"
                        aria-label="결제 조건 선택"
                        value={variant.payment_plan}
                        onChange={(e) => {
                          const plan = e.target.value as PaymentPlan;
                          setVariant((v) => ({
                            payment_plan: plan,
                            payment_terms:
                              plan === "auto"
                                ? autoPaymentTerms(computeTotals(itemsOf(v)).subtotal)
                                : plan === "custom"
                                  ? termsOf("quote", v)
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
                      value={termsOf("quote", variant)}
                      onChange={(e) => setVariant({ payment_terms: e.target.value, payment_plan: "custom" })}
                    />
                    <span className="adm-footnote">
                      {variant.payment_plan === "auto"
                        ? `자동: ${multi ? "이 안의 " : ""}공급가(VAT 별도) ${formatWon(FULL_PREPAY_UNDER)} 미만이면 선금 100%, 이상이면 50/50. 금액이 바뀌면 따라 바뀌어요.`
                        : "계약서를 만들면 이 조건의 선금 비율이 계약서에 들어가요."}
                    </span>
                  </div>
                  <label className="adm-label">
                    비고
                    <textarea className="adm-input" rows={8} maxLength={4000} value={form.notes} onChange={(e) => set("notes", e.target.value)} />
                  </label>
                </div>
              </Section>
            ) : (
              <section className="adm-card">
                <div className="adm-card-head">
                  <h2>계약 조항</h2>
                </div>
                <p className="adm-alert adm-alert-muted">{CONTRACT_TEMPLATE_NOTE}</p>
                <TemplatePicker form={form} setForm={setForm} settings={settings} all={all} />
                <div className="adm-label">
                  <span id="adm-doc-body-label">본문</span>
                  <RichEditor
                    value={form.body}
                    onChange={(v) => set("body", v)}
                    label="계약서 본문"
                    minHeight={420}
                    testId="contract-body"
                    variables={editorVariables(form, settings)}
                    articles
                  />
                </div>
              </section>
            )}

            {form.kind === "contract" && (
              <AnnexesCard form={form} setForm={setForm} all={all} doc={doc} />
            )}
          </form>
        ) : (
          <div className="adm-stack-lg">
            {doc!.kind === "contract" && (
              <RevisionsCard doc={doc!} revisions={detail.data?.revisions ?? []} loading={detail.isPending} />
            )}
            <DocumentInfo doc={doc!} url={url} detail={detail.data} settings={settings} />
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

// ---------------------------------------------------------------------------
// 안별 견적: option tabs (add / rename / reorder / duplicate / remove)
// ---------------------------------------------------------------------------

const MAX_OPTIONS = 8;

function OptionsBar({
  form,
  setForm,
  totals,
}: {
  form: Form;
  setForm: React.Dispatch<React.SetStateAction<Form>>;
  totals: number[];
}) {
  const active = Math.min(form.active, form.variants.length - 1);
  const v = form.variants[active];
  const multi = form.variants.length >= 2;

  const add = (copyFrom: FormVariant | null) =>
    setForm((f) => {
      if (f.variants.length >= MAX_OPTIONS) return f;
      const variants = f.variants.map((x, i) => (x.name.trim() ? x : { ...x, name: optionLetter(i) }));
      const n = variants.length;
      const next: FormVariant = copyFrom
        ? {
            ...copyFrom,
            key: key(),
            id: variantId(),
            name: `${optionLetter(n)}${copyFrom.name.includes("·") ? ` · ${copyFrom.name.split(/\s*·\s*/).slice(1).join(" · ")}` : ""}`,
            items: copyFrom.items.map((it) => ({ ...it, key: key() })),
          }
        : {
            key: key(),
            id: variantId(),
            name: optionLetter(n),
            summary: "",
            items: [blankItem()],
            payment_plan: "auto",
            payment_terms: autoPaymentTerms(0),
            duration: "",
          };
      return { ...f, variants: [...variants, next], active: n };
    });
  const move = (d: -1 | 1) =>
    setForm((f) => {
      const j = active + d;
      if (j < 0 || j >= f.variants.length) return f;
      const variants = [...f.variants];
      [variants[active], variants[j]] = [variants[j], variants[active]];
      return { ...f, variants, active: j };
    });
  const remove = () => {
    if (!window.confirm(`${v.name || optionLetter(active)}을(를) 지울까요? 이 안의 품목도 함께 지워져요.`)) return;
    setForm((f) => {
      const variants = f.variants.filter((_, i) => i !== active);
      return { ...f, variants, active: Math.max(0, Math.min(active, variants.length - 1)) };
    });
  };
  const patch = (p: Partial<FormVariant>) =>
    setForm((f) => ({ ...f, variants: f.variants.map((x, i) => (i === active ? { ...x, ...p } : x)) }));

  if (!multi) {
    return (
      <section className="adm-card adm-doc-options-cta">
        <div className="adm-card-head">
          <h2>안별 견적</h2>
          <span className="adm-muted">A안·B안처럼 여러 안을 나란히 비교하게 할 수 있어요</span>
        </div>
        <div className="adm-pair">
          <button type="button" className="adm-btn adm-btn-sm" onClick={() => add(v)}>
            <Copy size={14} aria-hidden="true" /> 이 안 복사해서 B안 만들기
          </button>
          <button type="button" className="adm-btn adm-btn-sm" onClick={() => add(null)}>
            <Plus size={14} aria-hidden="true" /> 빈 안 추가
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="adm-card adm-doc-variants" aria-label="안별 견적">
      <div className="adm-card-head">
        <h2>안별 견적 ({form.variants.length}개 안)</h2>
        <span className="adm-muted">고객이 한 안을 골라 승인해요. 안마다 결제 조건이 따로 계산돼요.</span>
      </div>
      <div className="adm-doc-option-tabs" role="tablist" aria-label="안 선택">
        {form.variants.map((x, i) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            aria-selected={i === active}
            className={`adm-doc-option-tab${i === active ? " is-active" : ""}`}
            onClick={() => setForm((f) => ({ ...f, active: i }))}
          >
            <strong>{x.name.trim() || optionLetter(i)}</strong>
            <span>{formatWon(totals[i] ?? 0)}</span>
          </button>
        ))}
        {form.variants.length < MAX_OPTIONS && (
          <button type="button" className="adm-doc-option-tab is-add" onClick={() => add(null)}>
            <Plus size={14} aria-hidden="true" /> 안 추가
          </button>
        )}
      </div>
      <div className="adm-form-grid">
        <label>
          안 이름
          <input
            className="adm-input"
            value={v.name}
            maxLength={60}
            placeholder={`${optionLetter(active)} · 기본`}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        <label>
          한 줄 요약
          <input
            className="adm-input"
            value={v.summary}
            maxLength={300}
            placeholder="예: 핵심 기능만 빠르게 오픈"
            onChange={(e) => patch({ summary: e.target.value })}
          />
        </label>
        <label>
          이 안의 예상 기간
          <input
            className="adm-input"
            value={v.duration}
            maxLength={60}
            placeholder="비우면 견적서 예상 기간을 따라요"
            data-testid="option-duration"
            onChange={(e) => patch({ duration: e.target.value })}
          />
        </label>
      </div>
      <div className="adm-pair adm-doc-option-tools">
        <button type="button" className="adm-btn adm-btn-sm" onClick={() => move(-1)} disabled={active === 0} aria-label="앞으로">
          <ArrowLeft size={14} aria-hidden="true" /> 앞으로
        </button>
        <button
          type="button"
          className="adm-btn adm-btn-sm"
          onClick={() => move(1)}
          disabled={active === form.variants.length - 1}
          aria-label="뒤로"
        >
          뒤로 <ArrowRight size={14} aria-hidden="true" />
        </button>
        <button type="button" className="adm-btn adm-btn-sm" onClick={() => add(v)} disabled={form.variants.length >= MAX_OPTIONS}>
          <Copy size={14} aria-hidden="true" /> 이 안 복사
        </button>
        <button type="button" className="adm-btn adm-btn-sm" onClick={remove}>
          <Trash2 size={14} aria-hidden="true" /> 이 안 삭제
        </button>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// 계약서 템플릿: pick → preview (조 n개) → insert with confirm (replaces the body)
// ---------------------------------------------------------------------------

function TemplatePicker({
  form,
  setForm,
  settings,
  all,
}: {
  form: Form;
  setForm: React.Dispatch<React.SetStateAction<Form>>;
  settings: DocumentSettingsRow;
  all: DocumentRow[];
}) {
  const [pick, setPick] = useState<ContractTemplateKey>(form.template);
  const meta = CONTRACT_TEMPLATES[pick];
  const count = buildContract(pick, templateInput(form, settings)).articles.length;
  const same = pick === form.template;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const digits = (v: string, max: number) => v.replace(/\D/g, "").slice(0, max);
  const has = (field: (typeof meta.fields)[number]) => meta.fields.includes(field);
  // 기능 추가 계약서: earlier signed contracts of anyone, newest first, as suggestions.
  const originals = all
    .filter((d) => d.kind === "contract" && d.status === "signed")
    .map((d) => ({ value: `${d.number} ${d.title}`.trim(), date: (d.signed_at ?? d.issue_date).slice(0, 10) }));

  const insert = () => {
    const question = same
      ? "지금 조항을 지우고 템플릿을 다시 넣을까요? (아래 조건이 반영돼요)"
      : `지금 조항을 지우고 '${meta.label}'(${count}개조)로 바꿀까요? (아래 조건이 반영돼요)`;
    if (form.body && !window.confirm(question)) return;
    setForm((f) => ({ ...f, template: pick, body: templateFor(f, settings, pick) }));
  };

  return (
    <div className="adm-doc-template" data-testid="template-picker">
      <div className="adm-doc-template-row">
        <label className="adm-label adm-doc-template-select">
          템플릿
          <select className="adm-input" value={pick} onChange={(e) => setPick(e.target.value as ContractTemplateKey)}>
            {TEMPLATE_KEYS.map((k) => (
              <option key={k} value={k}>
                {CONTRACT_TEMPLATES[k].label}
                {k === form.template ? " (지금 본문)" : ""}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={`adm-btn adm-btn-sm${same ? "" : " adm-btn-primary"}`} onClick={insert}>
          {same ? "템플릿 다시 넣기" : "이 템플릿 넣기"}
        </button>
      </div>
      <p className="adm-footnote" data-testid="template-summary">
        {count}개조 · {meta.summary}
      </p>
      <div className="adm-form-grid adm-doc-options">
        {meta.usesDeposit && (
          <label>
            선금 비율 (%)
            <input className="adm-input" inputMode="numeric" value={form.deposit_percent} onChange={(e) => set("deposit_percent", digits(e.target.value, 3))} />
          </label>
        )}
        {meta.usesWarranty && (
          <label>
            하자보수 기간 (개월)
            <input className="adm-input" inputMode="numeric" value={form.warranty_months} onChange={(e) => set("warranty_months", digits(e.target.value, 2))} />
          </label>
        )}
        {has("designRounds") && (
          <label>
            디자인 수정 횟수 (회)
            <input className="adm-input" inputMode="numeric" value={form.design_rounds} onChange={(e) => set("design_rounds", digits(e.target.value, 2))} />
          </label>
        )}
        {has("monthlyFee") && (
          <label>
            월 유지보수료 (원, VAT 포함)
            <input
              className="adm-input"
              inputMode="numeric"
              placeholder="비우면 계약 금액"
              value={form.monthly_fee}
              onChange={(e) => set("monthly_fee", digits(e.target.value, 11))}
            />
          </label>
        )}
        {has("includedHours") && (
          <label>
            월 포함 작업 시간 (시간)
            <input className="adm-input" inputMode="numeric" value={form.included_hours} onChange={(e) => set("included_hours", digits(e.target.value, 3))} />
          </label>
        )}
        {has("originalContract") && (
          <label className="adm-span-2">
            원계약 (번호·이름)
            <input
              className="adm-input"
              list="adm-doc-originals"
              maxLength={120}
              placeholder="예: PC26-7K3X-9M2A 주문 관리 시스템 개발"
              value={form.original_contract}
              onChange={(e) => {
                const v = e.target.value;
                const hit = originals.find((o) => o.value === v);
                setForm((f) => ({ ...f, original_contract: v, ...(hit ? { original_date: hit.date } : {}) }));
              }}
            />
            <datalist id="adm-doc-originals">
              {originals.map((o) => (
                <option key={o.value} value={o.value} />
              ))}
            </datalist>
          </label>
        )}
        {has("originalDate") && (
          <label>
            원계약 체결일
            <input className="adm-input" type="date" value={form.original_date} onChange={(e) => set("original_date", e.target.value)} />
          </label>
        )}
        <label className="adm-span-2">
          관할 법원
          <input className="adm-input" value={form.court} maxLength={40} onChange={(e) => set("court", e.target.value)} />
        </label>
      </div>
      <p className="adm-footnote">
        조건을 바꾸면 &lsquo;템플릿 다시 넣기&rsquo;로 조항에 반영돼요. 조항을 넣거나 뺐다면 에디터의 &lsquo;조 번호 정리&rsquo;로 번호와 본문 참조를 같이 고칠 수 있어요. 별첨은 본문에 &ldquo;세부 범위는 별첨 1에 따른다&rdquo;처럼 번호로 적어 주세요.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 별첨 (annexes): presets, reorder, delete, same editor as the body
// ---------------------------------------------------------------------------

function AnnexesCard({
  form,
  setForm,
  all,
  doc,
}: {
  form: Form;
  setForm: React.Dispatch<React.SetStateAction<Form>>;
  all: DocumentRow[];
  doc: DocumentRow | null;
}) {
  const quotes = all.filter((d) => d.kind === "quote" && d.status !== "void");
  const patch = (i: number, p: Partial<FormAnnex>) =>
    setForm((f) => ({ ...f, annexes: f.annexes.map((a, j) => (j === i ? { ...a, ...p } : a)) }));
  const move = (i: number, d: -1 | 1) =>
    setForm((f) => {
      const j = i + d;
      if (j < 0 || j >= f.annexes.length) return f;
      const annexes = [...f.annexes];
      [annexes[i], annexes[j]] = [annexes[j], annexes[i]];
      return { ...f, annexes };
    });
  const remove = (i: number) => {
    const a = form.annexes[i];
    if ((a.body.trim() || a.kind === "quote") && !window.confirm(`${annexHeading(i, a.title)}을(를) 지울까요?`)) return;
    setForm((f) => ({ ...f, annexes: f.annexes.filter((_, j) => j !== i) }));
  };
  const add = (preset: AnnexPreset) =>
    setForm((f) => {
      if (f.annexes.length >= ANNEX_MAX) return f;
      const linked = f.quote_id ? all.find((d) => d.id === f.quote_id) : null;
      const annex: FormAnnex =
        preset === "quote"
          ? {
              key: key(),
              id: newAnnexId(),
              title: "견적서",
              kind: "quote",
              body: "",
              quote_id: linked?.id ?? null,
              option_id: f.quote_option?.id ?? (linked ? approvedOption(linked)?.id ?? null : null),
            }
          : preset === "blank"
            ? { key: key(), id: newAnnexId(), title: "", kind: "text", body: "", quote_id: null, option_id: null }
            : { key: key(), id: newAnnexId(), ...ANNEX_TEXT_PRESETS[preset], kind: "text", quote_id: null, option_id: null };
      return { ...f, annexes: [...f.annexes, annex] };
    });

  const mentioned = annexMentions(form.body);
  const missing = mentioned.filter((n) => n > form.annexes.length);

  return (
    <section className="adm-card adm-doc-annexes" aria-label="별첨">
      <div className="adm-card-head">
        <h2>별첨 ({form.annexes.length})</h2>
        <span className="adm-muted">별첨마다 새 페이지에서 &ldquo;별첨 n. 제목&rdquo;으로 시작해요</span>
      </div>
      {missing.length > 0 && (
        <p className="adm-alert" role="status">
          본문에 별첨 {missing.join(", ")}이(가) 적혀 있는데 별첨은 {form.annexes.length}개예요. 순서를 바꿨다면 본문 번호도 확인해 주세요.
        </p>
      )}
      {form.annexes.length === 0 && !doc?.items.length && (
        <p className="adm-muted">아직 별첨이 없어요. 아래에서 추가해 주세요.</p>
      )}
      {form.annexes.length === 0 && Boolean(doc?.items.length) && (
        <p className="adm-muted">별첨이 없으면 예전처럼 &ldquo;별첨. 견적 내역&rdquo;(품목 표) 한 장이 붙어요.</p>
      )}
      <ol className="adm-doc-annex-list">
        {form.annexes.map((a, i) => {
          const source = a.kind === "quote" && a.quote_id ? all.find((d) => d.id === a.quote_id) : null;
          const sourceOptions = source ? optionsOf(source) : [];
          return (
            <li key={a.key} className="adm-doc-annex" data-annex-index={i}>
              <div className="adm-doc-annex-head">
                <span className="adm-doc-annex-n">별첨 {i + 1}.</span>
                <input
                  className="adm-input"
                  value={a.title}
                  maxLength={80}
                  placeholder="제목 (예: 과업 범위서)"
                  aria-label={`별첨 ${i + 1} 제목`}
                  onChange={(e) => patch(i, { title: e.target.value })}
                />
                <span className="adm-doc-item-tools">
                  <button type="button" className="adm-icon-btn" aria-label={`별첨 ${i + 1} 위로`} onClick={() => move(i, -1)} disabled={i === 0}>
                    <ArrowUp size={14} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="adm-icon-btn"
                    aria-label={`별첨 ${i + 1} 아래로`}
                    onClick={() => move(i, 1)}
                    disabled={i === form.annexes.length - 1}
                  >
                    <ArrowDown size={14} aria-hidden="true" />
                  </button>
                  <button type="button" className="adm-icon-btn" aria-label={`별첨 ${i + 1} 삭제`} onClick={() => remove(i)}>
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </span>
              </div>
              {a.kind === "quote" ? (
                <div className="adm-form-grid">
                  <label>
                    첨부할 견적
                    <select
                      className="adm-input"
                      value={a.quote_id ?? ""}
                      onChange={(e) => {
                        const q = all.find((d) => d.id === e.target.value) ?? null;
                        patch(i, { quote_id: q?.id ?? null, option_id: q ? approvedOption(q)?.id ?? null : null });
                      }}
                    >
                      <option value="">이 계약서의 견적 내역</option>
                      {quotes.map((q) => (
                        <option key={q.id} value={q.id}>
                          {documentNumber(q.number, q.version)} · {q.recipient_company || q.recipient_name || "고객"} · {q.title || "건명 없음"}
                        </option>
                      ))}
                    </select>
                  </label>
                  {sourceOptions.length > 0 && (
                    <label>
                      안
                      <select
                        className="adm-input"
                        value={a.option_id ?? sourceOptions[0].id}
                        onChange={(e) => patch(i, { option_id: e.target.value })}
                      >
                        {sourceOptions.map((o) => (
                          <option key={o.id} value={o.id}>
                            {o.name} · {formatWon(o.total)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <p className="adm-footnote adm-span-2">
                    견적의 품목·합계가 그대로 표로 들어가요. 발송하는 순간의 내용으로 고정돼요.
                  </p>
                </div>
              ) : (
                <RichEditor
                  value={a.body}
                  onChange={(body) => patch(i, { body })}
                  label={`별첨 ${i + 1} 내용`}
                  minHeight={180}
                  testId={`annex-body-${i}`}
                />
              )}
            </li>
          );
        })}
      </ol>
      <div className="adm-pair">
        {(Object.keys(ANNEX_PRESET_LABELS) as AnnexPreset[]).map((p) => (
          <button
            key={p}
            type="button"
            className="adm-btn adm-btn-sm"
            disabled={form.annexes.length >= ANNEX_MAX}
            onClick={() => add(p)}
          >
            <Plus size={14} aria-hidden="true" /> {ANNEX_PRESET_LABELS[p]}
          </button>
        ))}
      </div>
    </section>
  );
}

function DocumentInfo({
  doc,
  url,
  detail,
  settings,
}: {
  doc: DocumentRow;
  url: string | null;
  settings: DocumentSettingsRow;
  detail?: { audit: { id: string; role: string; signer_name: string; signer_title: string; signed_at: string; ip: string | null; user_agent: string | null; content_hash: string }[]; events: { id: string; created_at: string; kind: string; detail: unknown }[] };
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
    revision: "문구 수정",
  };
  const revisionLabels: Record<string, string> = {
    propose: "문구 수정 제안",
    accept: "문구 수정 동의(반영)",
    reject: "문구 수정 거절",
    withdraw: "문구 수정 취소",
  };
  const eventLabel = (e: { kind: string; detail: unknown }) => {
    const d = (e.detail ?? {}) as { reason?: string; action?: string; by?: string; seq?: number; file?: string };
    if (e.kind === "sign_failed" && d.reason === "passcode") return eventLabels.passcode;
    if (e.kind === "view" && d.file && d.file in PROVIDER_FILE_LABELS) {
      return `${PROVIDER_FILE_LABELS[d.file as ProviderFileKind]} 받음`;
    }
    if (e.kind === "revision" && d.action) {
      return `${d.by === "client" ? "고객" : "플럭"} ${revisionLabels[d.action] ?? eventLabels.revision}${d.seq ? ` (${d.seq}번)` : ""}`;
    }
    return eventLabels[e.kind] ?? e.kind;
  };
  return (
    <>
      {url && (
        <Section title="고객에게 보낼 링크">
          <SharePanel doc={doc} url={url} />
        </Section>
      )}
      {url && (
        <Section title="고객이 받는 파일">
          {PROVIDER_FILE_KINDS.some((k) => providerFilePath(settings, k)) ? (
            <div className="adm-pair" data-testid="admin-provider-files">
              {PROVIDER_FILE_KINDS.filter((k) => providerFilePath(settings, k)).map((k) => (
                <a key={k} className="adm-btn adm-btn-sm" href={providerFileUrl(k)} download>
                  {PROVIDER_FILE_LABELS[k]} 받기
                </a>
              ))}
            </div>
          ) : null}
          <p className="adm-footnote">
            고객 링크에도 같은 버튼이 보여요(비밀번호 확인 뒤, 인쇄본엔 없음). 지금 설정에 올린 파일이 나가요.{" "}
            <AdminLink href="/admin/documents/settings">설정에서 바꾸기</AdminLink>
          </p>
        </Section>
      )}
      {doc.selected_option && (
        <section className="adm-card adm-doc-approved" aria-label="승인안">
          <h2 className="adm-card-title">
            승인안: <strong data-testid="approved-option">{doc.selected_option.name}</strong>
          </h2>
          <p>
            합계 {formatWon(doc.selected_option.total)} (공급가 {formatWon(doc.selected_option.subtotal)} + 부가세{" "}
            {formatWon(doc.selected_option.vat)}). &lsquo;계약서 만들기&rsquo;는 이 안으로 만들어요.
          </p>
        </section>
      )}
      {isMultiOption(doc) && !doc.selected_option && (
        <Section title="안별 견적">
          <ul className="adm-doc-audit">
            {optionsOf(doc).map((o) => (
              <li key={o.id}>
                <strong>{o.name}</strong> {formatWon(o.total)}
                <span className="adm-muted">{o.payment_terms}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <Section title="진행">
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
      </Section>
      <Section title="서명 기록">
        {detail?.audit.length ? (
          <ul className="adm-doc-audit">
            {detail.audit.map((s) => (
              <li key={s.id}>
                <strong>{s.role === "client" ? "고객" : "공급자"}</strong> {s.signer_title} {s.signer_name}
                {s.user_agent?.startsWith("admin:revision:") && (
                  <span className="adm-muted">수정 {s.user_agent.slice("admin:revision:".length)}번 반영 문구에 도장</span>
                )}
                <span className="adm-muted">
                  {fmtDateTime(s.signed_at)}
                  {s.ip ? ` · IP ${s.ip}` : ""}
                </span>
                {s.user_agent && !s.user_agent.startsWith("admin") && <span className="adm-muted adm-break">{s.user_agent}</span>}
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
      </Section>
      <Section title="기록">
        {detail?.events.length ? (
          <ol className="adm-activity">
            {detail.events.slice(0, 40).map((e) => (
              <li key={e.id}>
                <time dateTime={e.created_at}>{fmtDateTime(e.created_at)}</time>
                <span>{eventLabel(e)}</span>
                <span className="adm-muted" />
              </li>
            ))}
          </ol>
        ) : (
          <Empty>기록이 아직 없어요.</Empty>
        )}
      </Section>
    </>
  );
}

// ---------------------------------------------------------------------------
// 계약서 문구 수정 (0007): client proposals to answer, owner proposals, history
// ---------------------------------------------------------------------------

function RevisionsCard({ doc, revisions, loading }: { doc: DocumentRow; revisions: RevisionItem[]; loading: boolean }) {
  const qc = useQueryClient();
  const { toast } = useAdmin();
  const [busy, startBusy] = useTransition();
  const [editing, setEditing] = useState<{ body: string; replaces: string | null } | null>(null);
  const [memo, setMemo] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [rejectMemo, setRejectMemo] = useState("");
  const pending = revisions.find((r) => r.status === "pending") ?? null;
  const revisable = doc.status === "sent" || doc.status === "viewed";
  const names = { client: doc.recipient_company || doc.recipient_name || "고객", provider: "플럭" };

  const run = (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, done: string) =>
    startBusy(async () => {
      const r = await fn();
      if (!r.ok) {
        toast(r.error, "error");
        return;
      }
      setEditing(null);
      setRejecting(false);
      setMemo("");
      setRejectMemo("");
      await Promise.all([
        qc.invalidateQueries({ queryKey: DOCS_KEY }),
        qc.invalidateQueries({ queryKey: ["document-detail", doc.id] }),
      ]);
      toast(done);
    });

  const startEdit = (body: string, replaces: string | null) => {
    setMemo("");
    setRejecting(false);
    setEditing({ body, replaces });
  };

  if (!revisable && !revisions.length) return null;

  return (
    <section className={`adm-card adm-doc-rev${pending ? " is-pending" : ""}`} aria-label="문구 수정" data-testid="admin-revisions">
      <h2 className="adm-card-title">
        {pending
          ? pending.author === "client"
            ? `고객 수정 요청 (${pending.seq}번)`
            : `보낸 수정 제안 (${pending.seq}번) · 고객 확인 대기`
          : `문구 수정${revisions.length ? ` · 이력 ${revisions.length}건` : ""}`}
      </h2>

      {pending && !editing && (
        <>
          <p className="adm-muted">
            {pending.author === "client"
              ? `${pending.author_name || names.client}님이 ${fmtDateTime(pending.created_at)}에 보냈어요. 수락하면 바로 계약서에 반영되고, 처리 전에는 고객이 서명할 수 없어요.`
              : `${fmtDateTime(pending.created_at)}에 보냈어요. 고객이 동의하면 반영돼요.`}
          </p>
          {pending.memo && <p className="adm-doc-rev-memo">“{pending.memo}”</p>}
          <RevisionDiff before={pending.body_before} after={pending.body_after} />
          {pending.author === "client" ? (
            rejecting ? (
              <div className="adm-stack">
                <label className="adm-label">
                  거절 이유 (고객에게 보여요)
                  <textarea className="adm-input" rows={3} maxLength={1000} value={rejectMemo} onChange={(e) => setRejectMemo(e.target.value)} />
                </label>
                <div className="adm-doc-rev-actions">
                  <button
                    type="button"
                    className="adm-btn adm-btn-primary"
                    disabled={busy}
                    onClick={() => run(() => decideDocumentRevision(doc.id, pending.id, "reject", rejectMemo), "거절했어요.")}
                  >
                    거절 보내기
                  </button>
                  <button type="button" className="adm-btn" disabled={busy} onClick={() => setRejecting(false)}>
                    돌아가기
                  </button>
                </div>
              </div>
            ) : (
              <div className="adm-doc-rev-actions">
                <button
                  type="button"
                  className="adm-btn adm-btn-primary"
                  disabled={busy}
                  onClick={() => {
                    if (!window.confirm("이 문구로 계약서를 바꿀까요? 고객 화면에도 바로 반영돼요.")) return;
                    run(() => decideDocumentRevision(doc.id, pending.id, "accept"), "수정 요청을 계약서에 반영했어요.");
                  }}
                >
                  수락(반영)
                </button>
                <button type="button" className="adm-btn" disabled={busy} onClick={() => startEdit(pending.body_after, pending.id)}>
                  고쳐서 다시 제안
                </button>
                <button type="button" className="adm-btn" disabled={busy} onClick={() => setRejecting(true)}>
                  거절
                </button>
              </div>
            )
          ) : (
            <div className="adm-doc-rev-actions">
              <button type="button" className="adm-btn" disabled={busy} onClick={() => startEdit(pending.body_after, pending.id)}>
                제안 고치기
              </button>
              <button
                type="button"
                className="adm-btn"
                disabled={busy}
                onClick={() => {
                  if (!window.confirm("보낸 수정 제안을 취소할까요?")) return;
                  run(() => decideDocumentRevision(doc.id, pending.id, "withdraw"), "수정 제안을 취소했어요.");
                }}
              >
                제안 취소
              </button>
            </div>
          )}
        </>
      )}

      {!pending && !editing && revisable && (
        <div className="adm-doc-rev-actions">
          <button type="button" className="adm-btn" disabled={busy || loading} onClick={() => startEdit(doc.body, null)}>
            문구 수정 제안
          </button>
          <span className="adm-muted">
            서명 전까지 본문 조항만 고칠 수 있어요. 금액·품목·별첨은 &lsquo;새 버전 만들기&rsquo;로 바꿔 주세요.
          </span>
        </div>
      )}

      {editing && (
        <div className="adm-stack">
          <RichEditor
            value={editing.body}
            onChange={(v) => setEditing((e) => (e ? { ...e, body: v } : e))}
            label="계약서 본문 수정 제안"
            minHeight={360}
            testId="admin-revision-body"
          />
          <label className="adm-label">
            메모 (고객에게 보여요)
            <textarea className="adm-input" rows={3} maxLength={1000} value={memo} onChange={(e) => setMemo(e.target.value)} />
          </label>
          <div className="adm-doc-rev-actions">
            <button
              type="button"
              className="adm-btn adm-btn-primary"
              disabled={busy}
              onClick={() =>
                run(
                  () =>
                    proposeDocumentRevision(doc.id, {
                      body: editing.body,
                      memo,
                      bodyRevision: doc.body_revision,
                      replaces: editing.replaces,
                    }),
                  "수정 제안을 보냈어요. 고객이 동의하면 반영돼요.",
                )
              }
            >
              수정 제안 보내기
            </button>
            <button type="button" className="adm-btn" disabled={busy} onClick={() => setEditing(null)}>
              취소
            </button>
          </div>
        </div>
      )}

      {revisions.length > 0 && (
        <div className="adm-stack">
          <p className="adm-muted">
            {doc.body_revision > 0 ? `지금 본문 = 수정 ${doc.body_revision}번 반영본. ` : ""}항목을 누르면 바뀐 곳이 보여요. PDF에는 합의된 본문만 들어가요.
          </p>
          <RevisionHistory revisions={revisions} names={names} />
        </div>
      )}
    </section>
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
        <Section title="공급자 정보 (문서에 찍히는 PLUCK 정보)">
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
                  bank_name: v("bank_name"),
                  bank_account: v("bank_account"),
                  bank_holder: v("bank_holder"),
                  business_type: v("business_type"),
                  business_item: v("business_item"),
                  quote_terms: v("quote_terms"),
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
              업태
              <input name="business_type" className="adm-input" defaultValue={settings.business_type} placeholder="예: 정보통신업" maxLength={60} />
            </label>
            <label>
              종목
              <input
                name="business_item"
                className="adm-input"
                defaultValue={settings.business_item}
                placeholder="예: 응용 소프트웨어 개발 및 공급업"
                maxLength={100}
              />
            </label>
            <label>
              입금 은행
              <input name="bank_name" className="adm-input" defaultValue={settings.bank_name} placeholder="예: 카카오뱅크" maxLength={40} />
            </label>
            <label>
              계좌번호
              <input
                name="bank_account"
                className="adm-input"
                defaultValue={settings.bank_account}
                placeholder="000-0000-0000"
                inputMode="numeric"
                maxLength={40}
              />
            </label>
            <label>
              예금주
              <input name="bank_holder" className="adm-input" defaultValue={settings.bank_holder} placeholder="예: 플럭(PLUCK) 심재형" maxLength={60} />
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
            <label className="adm-span-2">
              기본 견적 조건 (새 견적서 비고에 미리 채워져요)
              <textarea
                name="quote_terms"
                className="adm-input"
                rows={9}
                maxLength={3000}
                defaultValue={settings.quote_terms}
                data-testid="settings-quote-terms"
              />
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
          <p className="adm-footnote">
            입금 계좌(은행·계좌번호)를 넣으면 견적서 공급자 칸과 계약서 개요에 &lsquo;입금 계좌&rsquo;로 찍히고, 새로 만드는 계약서 제6조에 계좌가
            적혀요. 발송할 때 문서마다 복사돼서, 나중에 바꿔도 이미 보낸 문서는 그대로예요.
          </p>
          <p className="adm-footnote">
            업태·종목은 견적서 공급자 칸에 찍혀요(비우면 줄이 안 나와요). 기본 견적 조건의 &lsquo;{WARRANTY_TOKEN}&rsquo;은 새 견적서를 만들 때 위
            하자보수 기간(예: 3개월)으로 바뀌고, 0개월이면 그 줄은 빠져요. 이미 만든 견적서는 안 바뀌어요.
          </p>
        </Section>

        <Section title="사업자등록증 · 통장 사본">
          <div className="adm-stack">
            {PROVIDER_FILE_KINDS.map((k) => (
              <ProviderFileRow key={k} kind={k} path={providerFilePath(settings, k)} busy={busy} run={run} refresh={refresh} />
            ))}
            <p className="adm-footnote">
              PDF·PNG·JPG, 4MB 이하. 고객이 문서 링크에서 비밀번호를 넣은 뒤 &lsquo;사업자등록증 받기&rsquo;·&lsquo;통장 사본 받기&rsquo;로 내려받아요
              (인쇄·PDF 에는 안 나와요). 문서마다 복사하지 않고 항상 지금 올린 파일이 나가요. 개인사업자 사업자등록증명에 주민등록번호가 보이면 뒷자리를
              가린 파일을 올려 주세요.
            </p>
          </div>
        </Section>

        <Section title="도장 / 서명">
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
        </Section>
      </div>
    </>
  );
}

/** One provider file (사업자등록증 / 통장 사본): preview, replace, remove. */
function ProviderFileRow({
  kind,
  path,
  busy,
  run,
  refresh,
}: {
  kind: ProviderFileKind;
  path: string | null;
  busy: boolean;
  run: (fn: () => Promise<void>) => void;
  refresh: () => Promise<void>;
}) {
  const { toast } = useAdmin();
  const label = PROVIDER_FILE_LABELS[kind];
  const isImage = Boolean(path && /\.(png|jpg)$/.test(path));
  const save = (file: File | null) =>
    run(async () => {
      let data: FormData | null = null;
      if (file) {
        if (file.size > 4 * 1024 * 1024) throw new Error(`${label} 파일은 4MB 이하여야 해요.`);
        data = new FormData();
        data.set("file", file);
      }
      const r = await saveProviderFile(kind, data);
      if (!r.ok) throw new Error(r.error);
      await refresh();
      toast(file ? `${label}을(를) 올렸어요.` : `${label}을(를) 지웠어요. 고객 링크에서 버튼이 사라져요.`);
    });
  return (
    <div className="adm-doc-file" data-testid={`provider-file-${kind}`}>
      <div className="adm-doc-file-head">
        <strong>{label}</strong>
        <span className="adm-muted">{path ? (isImage ? "이미지" : "PDF") : "없음"}</span>
      </div>
      {path && isImage && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="adm-doc-file-preview" src={providerFileUrl(kind, true) + `&v=${encodeURIComponent(path)}`} alt={`${label} 미리보기`} />
      )}
      <div className="adm-pair">
        {path && (
          <a className="adm-btn adm-btn-sm" href={providerFileUrl(kind, true) + `&v=${encodeURIComponent(path)}`} target="_blank" rel="noreferrer">
            열어 보기
          </a>
        )}
        <label className="adm-btn adm-btn-sm">
          {path ? "바꾸기" : "올리기"}
          <input
            type="file"
            accept="application/pdf,image/png,image/jpeg"
            hidden
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) save(file);
            }}
          />
        </label>
        {path && (
          <button
            type="button"
            className="adm-btn adm-btn-sm"
            disabled={busy}
            onClick={() => {
              if (window.confirm(`${label}을(를) 지울까요? 고객 링크에서도 바로 사라져요.`)) save(null);
            }}
          >
            지우기
          </button>
        )}
      </div>
    </div>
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
