"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getAdmin } from "@/lib/crm/auth";
import {
  addDays,
  autoDepositPercent,
  bankAccountText,
  autoPaymentTerms,
  computeTotals,
  depositFromTerms,
  itemAmount,
  planDeposit,
  planOf,
  PROVIDER_FILE_KINDS,
  PROVIDER_FILE_LABELS,
  todayKst,
  type ProviderFileKind,
} from "@/lib/documents/format";
import {
  ANNEX_MAX,
  annexQuoteFrom,
  approvedOption,
  isMultiOption,
  optionLetter,
  optionsOf,
  priceOption,
} from "@/lib/documents/options";
import { adminRepo, type DocInsert, type DocRepo } from "@/lib/documents/repo";
import { normalizeRich } from "@/lib/documents/rich";
import {
  closePendingRevision,
  decideRevision,
  proposeRevision,
  revisionError,
  REVISION_MEMO_MAX,
  revisionViews,
  type RevisionView,
} from "@/lib/documents/revisions";
import {
  applyProviderSignature,
  contentHash,
  decodeSignaturePng,
  paperSignatures,
  pngDataUrl,
  providerFromSettings,
  providerOf,
  PROVIDER_FILE_MAX_BYTES,
  PROVIDER_FILE_TYPES,
  publicUrl,
  sniffProviderFile,
} from "@/lib/documents/service";
import { contractTemplate, DEFAULT_TEMPLATE } from "@/lib/documents/template";
import type {
  DocumentAnnex,
  DocumentEventRow,
  DocumentRow,
  DocumentSettingsRow,
  DocumentSignatureRow,
} from "@/lib/supabase/types";
import type { PaperSignature } from "@/components/documents/paper";

/**
 * Admin document operations. Unlike the rest of the CRM (browser writes straight to
 * Supabase), documents go through these Server Functions because numbering, totals,
 * provider snapshots, seal copies and version chains must be computed server-side,
 * and so the same code runs against the dev fixture store. Every call re-checks the
 * admin; rows are read/written with the RLS-scoped session client.
 */

type Fail = { ok: false; error: string };
type Ok<T> = { ok: true } & T;

async function context() {
  const admin = await getAdmin();
  if (!admin) throw new Error("관리자 권한이 없어요. 다시 로그인해 주세요.");
  return { admin, repo: adminRepo(admin.supabase) };
}

function failure(error: unknown): Fail {
  const message = error instanceof Error ? error.message : "처리하지 못했어요.";
  if (/content can no longer change|is signed|is void|already sent|frozen/i.test(message)) {
    return { ok: false, error: "발송·서명된 문서는 내용을 바꿀 수 없어요. '새 버전 만들기'를 써 주세요." };
  }
  if (/bank_|business_cert_path|bankbook_path/.test(message) && /column|schema cache/i.test(message)) {
    return { ok: false, error: "입금 계좌·파일 칸이 아직 없어요. supabase/migrations/0011_document_payment_account.sql 을 먼저 적용해 주세요." };
  }
  if (/business_type|business_item|quote_terms/.test(message) && /column|schema cache/i.test(message)) {
    return { ok: false, error: "업태·종목·기본 견적 조건 칸이 아직 없어요. supabase/migrations/0013_quote_paper_fields.sql 을 먼저 적용해 주세요." };
  }
  return { ok: false, error: message };
}

export type DocumentsData = {
  documents: DocumentRow[];
  settings: DocumentSettingsRow;
  seal: string | null;
};

export async function loadDocuments(): Promise<Ok<DocumentsData> | Fail> {
  try {
    const { repo } = await context();
    const [documents, settings] = await Promise.all([repo.list(), repo.settings()]);
    const seal = settings.signature_path ? pngDataUrl(await repo.getFile(settings.signature_path)) : null;
    return { ok: true, documents, settings, seal };
  } catch (error) {
    return failure(error);
  }
}

export type DocumentDetail = {
  signatures: PaperSignature[];
  audit: Omit<DocumentSignatureRow, "image_path">[];
  events: DocumentEventRow[];
  /** 0007 계약서 문구 수정 history (oldest first); [] for quotes. */
  revisions: RevisionView[];
};

export async function loadDocumentDetail(id: string): Promise<Ok<DocumentDetail> | Fail> {
  try {
    const { repo } = await context();
    const [rows, events, revisions] = await Promise.all([repo.signatures(id), repo.events(id), repo.revisions(id)]);
    return {
      ok: true,
      revisions: revisionViews(revisions),
      signatures: await paperSignatures(repo, rows),
      audit: rows.map((row) => {
        const rest: Partial<DocumentSignatureRow> = { ...row };
        delete rest.image_path;
        return rest as Omit<DocumentSignatureRow, "image_path">;
      }),
      events,
    };
  } catch (error) {
    return failure(error);
  }
}

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional()
  .transform((v) => v || null);
const text = (max: number) => z.string().trim().max(max).default("");
const uuid = z.string().uuid().nullable().optional().transform((v) => v || null);

const itemSchema = z.object({
  name: z.string().trim().min(1, "품목 이름을 입력해 주세요.").max(120),
  description: text(500),
  qty: z.coerce.number().min(0).max(1_000_000),
  unit: text(10),
  unit_price: z.coerce.number().min(0).max(1_000_000_000_000),
});

const planSchema = z.enum(["auto", "100", "70", "50", "custom"]);

/** 안별 견적: 2+ entries = multi-option quote. Totals/terms are recomputed here. */
const optionSchema = z.object({
  id: z.string().trim().max(64).optional(),
  name: text(60),
  summary: text(300),
  items: z.array(itemSchema).max(80),
  payment_plan: planSchema.optional(),
  payment_terms: text(2000),
  duration: text(60).optional(),
});

const annexSchema = z.object({
  id: z.string().trim().max(64).optional(),
  title: text(80),
  kind: z.enum(["text", "quote"]),
  body: z.string().max(30000).default(""),
  /** Only the source reference is trusted from the browser; the snapshot is rebuilt here. */
  quote: z
    .object({
      quote_id: z.string().uuid().nullable().optional(),
      option_id: z.string().max(64).nullable().optional(),
    })
    .nullable()
    .optional(),
});

const draftSchema = z.object({
  id: uuid,
  kind: z.enum(["quote", "contract"]),
  title: text(120),
  client_id: uuid,
  project_id: uuid,
  quote_id: uuid,
  recipient_company: text(120),
  recipient_name: text(60),
  recipient_email: text(120),
  recipient_phone: text(40),
  recipient_business_number: text(20),
  recipient_address: text(200),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  valid_until: date,
  term_start: date,
  term_end: date,
  items: z.array(itemSchema).max(80),
  quote_options: z.array(optionSchema).max(8).nullable().optional(),
  annexes: z.array(annexSchema).max(ANNEX_MAX).default([]),
  notes: text(4000),
  payment_terms: text(2000),
  body: text(60000),
  options: z
    .object({
      deposit_percent: z.coerce.number().int().min(0).max(100).optional(),
      warranty_months: z.coerce.number().int().min(0).max(60).optional(),
      court: z.string().trim().max(40).optional(),
      payment_plan: planSchema.optional(),
      quote_option: z.object({ id: z.string().max(64), name: z.string().max(60) }).nullable().optional(),
      template: z.enum(["sw", "web", "maintenance", "change"]).optional(),
      design_rounds: z.coerce.number().int().min(0).max(20).optional(),
      monthly_fee: z.coerce.number().int().min(0).max(10_000_000_000).optional(),
      included_hours: z.coerce.number().int().min(0).max(200).optional(),
      original_contract: z.string().trim().max(120).optional(),
      original_date: date.optional(),
      duration: z.string().trim().max(60, "예상 기간은 60자까지예요.").optional(),
    })
    .default({}),
});

export type DraftInput = z.input<typeof draftSchema>;

export async function saveDraft(raw: DraftInput): Promise<Ok<{ doc: DocumentRow }> | Fail> {
  try {
    const { repo } = await context();
    const parsed = draftSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "입력값을 확인해 주세요." };
    const input = parsed.data;
    const items = input.items.map((item) => ({
      ...item,
      qty: Math.round(item.qty * 100) / 100,
      unit_price: Math.round(item.unit_price),
      amount: itemAmount(item),
    }));
    const totals = computeTotals(items);
    const { id, quote_options: rawOptions, annexes: rawAnnexes, ...fields } = input;
    const row: DocInsert & typeof fields = {
      ...fields,
      items,
      ...totals,
      body: fields.kind === "contract" ? normalizeRich(fields.body) : "",
      quote_options: null,
      annexes: [],
    };
    if (row.kind === "quote") {
      // 0013 예상 기간 (quote-level). Stored only when set, so quotes without it hash as before.
      const duration = row.options.duration?.trim() ?? "";
      if (rawOptions && rawOptions.length >= 2) {
        // 안별 견적: every option is priced on its own (500만원 rule on its own 공급가);
        // the legacy columns mirror the first option so list/number/totals keep working.
        const seen = new Set<string>();
        const opts = rawOptions.map((o, i) => {
          let oid = o.id && /^[\w-]{1,64}$/.test(o.id) ? o.id : randomUUID();
          if (seen.has(oid)) oid = randomUUID();
          seen.add(oid);
          return priceOption({
            id: oid,
            name: o.name || optionLetter(i),
            summary: o.summary,
            items: o.items,
            payment_plan: o.payment_plan ?? null,
            payment_terms: o.payment_terms,
            duration: o.duration,
          });
        });
        const first = opts[0];
        row.items = first.items;
        row.subtotal = first.subtotal;
        row.vat = first.vat;
        row.total = first.total;
        row.payment_terms = first.payment_terms;
        row.options = {
          payment_plan: first.payment_plan,
          ...(first.deposit_percent === undefined ? {} : { deposit_percent: first.deposit_percent }),
          ...(duration ? { duration } : {}),
        };
        row.quote_options = opts;
      } else {
        // 결제 조건 rule (공급가 500만원 미만 = 선금 100%) is applied here too, so the saved
        // terms always match the saved totals when the plan is "auto".
        const plan = row.options.payment_plan ?? planOf(row.payment_terms, totals.subtotal);
        if (plan === "auto") row.payment_terms = autoPaymentTerms(totals.subtotal);
        const deposit = planDeposit(plan, totals.subtotal, row.payment_terms);
        row.options = {
          payment_plan: plan,
          ...(deposit === null ? {} : { deposit_percent: deposit }),
          ...(duration ? { duration } : {}),
        };
      }
    } else {
      const self = { ...(id ? await repo.get(id) : null), ...row, id: id ?? "" } as DocumentRow;
      row.annexes = await buildAnnexes(repo, rawAnnexes, self);
    }
    if (id) {
      const doc = await repo.update(id, row, ["draft"]);
      if (!doc) return { ok: false, error: "작성 중인 문서만 고칠 수 있어요. 발송된 문서는 '새 버전 만들기'를 써 주세요." };
      return { ok: true, doc };
    }
    const doc = await repo.insert(row as DocInsert);
    return { ok: true, doc };
  } catch (error) {
    return failure(error);
  }
}

export async function sendDocument(id: string): Promise<Ok<{ doc: DocumentRow; url: string; sealApplied: boolean }> | Fail> {
  try {
    const { repo } = await context();
    const current = await repo.get(id);
    if (!current) return { ok: false, error: "문서를 찾지 못했어요." };
    if (current.status !== "draft") return { ok: false, error: "이미 발송된 문서예요." };
    if (!current.items.length && current.kind === "quote") return { ok: false, error: "품목을 하나 이상 넣어 주세요." };
    const settings = await repo.settings();
    const provider = providerFromSettings(settings);
    // "견적서 첨부" annexes are re-read from their quote one last time and frozen with the send.
    const annexes = current.annexes.length ? await refreshAnnexes(repo, current.annexes, current) : current.annexes;
    const doc = await repo.update(
      id,
      { status: "sent", sent_at: new Date().toISOString(), provider, ...(current.annexes.length ? { annexes } : {}) },
      ["draft"],
    );
    if (!doc) return { ok: false, error: "이미 발송된 문서예요." };
    const sealApplied = await applyProviderSignature(repo, doc, settings, provider);
    await repo.addEvent({ document_id: id, kind: "sent", detail: { seal: sealApplied } });
    return { ok: true, doc, url: publicUrl(doc.public_token), sealApplied };
  } catch (error) {
    return failure(error);
  }
}

export async function voidDocument(id: string): Promise<Ok<{ doc: DocumentRow }> | Fail> {
  try {
    const { repo } = await context();
    const current = await repo.get(id);
    if (current) await closePendingRevision(repo, current, "문서를 무효 처리했어요.");
    const doc = await repo.update(
      id,
      { status: "void", voided_at: new Date().toISOString() },
      ["draft", "sent", "viewed", "signed"],
    );
    if (!doc) return { ok: false, error: "이미 무효 처리된 문서예요." };
    await repo.addEvent({ document_id: id, kind: "void" });
    return { ok: true, doc };
  } catch (error) {
    return failure(error);
  }
}

/** Revise a sent/signed document: copy into a new draft (same number, version + 1), void the old one. */
export async function newVersion(id: string): Promise<Ok<{ doc: DocumentRow }> | Fail> {
  try {
    const { repo } = await context();
    const old = await repo.get(id);
    if (!old) return { ok: false, error: "문서를 찾지 못했어요." };
    if (old.status === "draft") return { ok: false, error: "작성 중인 문서는 바로 고치면 돼요." };
    if (old.superseded_by) return { ok: false, error: "이미 새 버전이 있어요." };
    const [all, settings] = await Promise.all([repo.list(), repo.settings()]);
    const version = Math.max(...all.filter((d) => d.number === old.number).map((d) => d.version), old.version) + 1;
    const doc = await repo.insert({
      ...copyContent(old, settings.quote_valid_days),
      number: old.number,
      version,
      supersedes_id: old.id,
    });
    if (old.status !== "void") {
      await closePendingRevision(repo, old, "새 버전을 만들었어요.");
      await repo.update(old.id, { status: "void", voided_at: new Date().toISOString(), superseded_by: doc.id });
    } else {
      await repo.update(old.id, { superseded_by: doc.id });
    }
    await repo.addEvent({ document_id: old.id, kind: "version", detail: { next: doc.id, version } });
    return { ok: true, doc };
  } catch (error) {
    return failure(error);
  }
}

/**
 * "계약서 만들기": client, items and totals from the quote + the default contract template.
 * A multi-option quote uses its approved option, or `optionId` (the admin picks one) while
 * it isn't approved yet. The quote is attached as 별첨 1 ("견적서 첨부").
 */
export async function contractFromQuote(
  quoteId: string,
  optionId?: string | null,
): Promise<Ok<{ doc: DocumentRow }> | (Fail & { needsOption?: boolean })> {
  try {
    const { repo } = await context();
    const quote = await repo.get(quoteId);
    if (!quote || quote.kind !== "quote") return { ok: false, error: "견적서를 찾지 못했어요." };
    let option = null as ReturnType<typeof approvedOption>;
    if (isMultiOption(quote)) {
      option = approvedOption(quote) ?? optionsOf(quote).find((o) => o.id === optionId) ?? null;
      if (!option) return { ok: false, error: "어느 안으로 계약서를 만들지 골라 주세요.", needsOption: true };
    }
    const base = option ?? quote;
    const settings = await repo.settings();
    const provider = providerFromSettings(settings);
    // 선금 % follows the quote's (option's) payment plan (100 / 70 / 50), not the settings default.
    const deposit =
      (option ? option.deposit_percent : quote.options.deposit_percent) ??
      depositFromTerms(base.payment_terms) ??
      autoDepositPercent(base.subtotal);
    const options = {
      deposit_percent: deposit,
      warranty_months: settings.warranty_months,
      court: settings.court,
      ...(option ? { quote_option: { id: option.id, name: option.name } } : {}),
      template: DEFAULT_TEMPLATE,
      design_rounds: 2,
    };
    const title = quote.title || "외주 개발";
    const doc = await repo.insert({
      ...copyContent(quote),
      kind: "contract",
      quote_id: quote.id,
      title: title.slice(0, 120),
      issue_date: todayKst(),
      valid_until: null,
      items: base.items,
      subtotal: base.subtotal,
      vat: base.vat,
      total: base.total,
      quote_options: null,
      notes: "",
      payment_terms: "",
      options,
      annexes: [
        { id: randomUUID(), title: "견적서", kind: "quote", body: "", quote: annexQuoteFrom(quote, option?.id ?? null) },
      ],
      body: contractTemplate({
        providerName: provider.company_name,
        clientName: quote.recipient_company || quote.recipient_name,
        title: quote.title,
        total: base.total,
        depositPercent: options.deposit_percent,
        warrantyMonths: options.warranty_months,
        court: options.court,
        termStart: null,
        termEnd: null,
        bankAccount: bankAccountText(provider),
        designRounds: options.design_rounds,
      }),
    });
    return { ok: true, doc };
  } catch (error) {
    return failure(error);
  }
}

/**
 * "복사해서 새로 작성": a new draft of the same kind with the same client, recipient,
 * items/options, terms, body and annexes; new number, issued today. Never copies
 * signatures, token, sent/viewed/signed fields, the snapshot, the hash or the approved 안.
 */
export async function duplicateDocument(id: string): Promise<Ok<{ doc: DocumentRow }> | Fail> {
  try {
    const { repo } = await context();
    const src = await repo.get(id);
    if (!src) return { ok: false, error: "문서를 찾지 못했어요." };
    const settings = await repo.settings();
    const doc = await repo.insert({
      ...copyContent(src, settings.quote_valid_days),
      annexes: src.annexes.map((a) => ({ ...a, id: randomUUID() })),
    });
    return { ok: true, doc };
  } catch (error) {
    return failure(error);
  }
}

/**
 * 삭제: 서명 안 된 문서는 상태와 상관없이 지운다(보낸 링크는 "찾을 수 없어요"가 된다).
 * 서명된 문서는 증거라 지우지 않는다 → archiveDocument 로 목록에서 숨긴다. (0012)
 */
export async function deleteDocument(id: string): Promise<Ok<object> | Fail> {
  try {
    const { repo } = await context();
    const doc = await repo.get(id);
    if (!doc) return { ok: true };
    if (doc.signed_at || doc.status === "signed") {
      return { ok: false, error: "서명된 문서는 기록이라 지울 수 없어요. '목록에서 숨기기'를 써 주세요." };
    }
    await repo.remove(id);
    return { ok: true };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (/restrict|foreign key|violates/i.test(msg)) {
      return { ok: false, error: "보낸 문서를 지우려면 supabase/migrations/0012_document_delete_archive.sql 을 먼저 적용해야 해요." };
    }
    return failure(error);
  }
}

/** 목록에서 숨기기 / 다시 보이기 (0012 archived_at). 내용은 그대로라 서명된 문서에도 쓸 수 있다. */
export async function archiveDocument(id: string, archived: boolean): Promise<Ok<{ doc: DocumentRow }> | Fail> {
  try {
    const { repo } = await context();
    const doc = await repo.update(id, { archived_at: archived ? new Date().toISOString() : null });
    if (!doc) return { ok: false, error: "문서를 찾지 못했어요." };
    return { ok: true, doc };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "";
    if (/archived_at/.test(msg)) return { ok: false, error: "숨기기는 0012 마이그레이션을 적용해야 쓸 수 있어요." };
    return failure(error);
  }
}

// ---------------------------------------------------------------------------
// 계약서 문구 수정 (0007): the owner proposes, or answers the client's proposal.
// ---------------------------------------------------------------------------

const revisionSchema = z.object({
  body: z.string().max(120_000, "본문이 너무 길어요."),
  memo: z.string().trim().max(REVISION_MEMO_MAX, `메모는 ${REVISION_MEMO_MAX}자까지 쓸 수 있어요.`).default(""),
  /** body_revision the owner was looking at (stale-page guard, like the client's expectedHash). */
  bodyRevision: z.number().int().min(0),
  replaces: z.string().uuid().nullable().optional(),
});

export type RevisionInput = z.input<typeof revisionSchema>;

function revisionFailure(error: unknown): Fail {
  const message = revisionError(error);
  return message ? { ok: false, error: message } : failure(error);
}

export async function proposeDocumentRevision(id: string, raw: RevisionInput): Promise<Ok<object> | Fail> {
  try {
    const { repo } = await context();
    const input = revisionSchema.parse(raw);
    const doc = await repo.get(id);
    if (!doc) return { ok: false, error: "문서를 찾지 못했어요." };
    if (doc.body_revision !== input.bodyRevision) {
      return { ok: false, error: "그사이 계약서 문구가 바뀌었어요. 새로고침해서 최신 내용을 확인해 주세요." };
    }
    const provider = providerOf(doc, await repo.settings());
    const result = await proposeRevision(repo, doc, {
      author: "provider",
      authorName: provider.company_name,
      body: input.body,
      memo: input.memo,
      expectedHash: contentHash(doc, provider),
      provider,
      replaces: input.replaces ?? null,
    });
    if (!result.ok) return result;
    await repo.addEvent({
      document_id: id,
      kind: "revision",
      detail: { action: "propose", seq: result.revision.seq, by: "provider" },
    });
    return { ok: true };
  } catch (error) {
    return revisionFailure(error);
  }
}

export async function decideDocumentRevision(
  id: string,
  revisionId: string,
  decision: "accept" | "reject" | "withdraw",
  memo = "",
): Promise<Ok<object> | Fail> {
  try {
    const { repo } = await context();
    const doc = await repo.get(id);
    if (!doc) return { ok: false, error: "문서를 찾지 못했어요." };
    const parsed = z
      .object({
        revisionId: z.string().uuid(),
        decision: z.enum(["accept", "reject", "withdraw"]),
        memo: z.string().trim().max(REVISION_MEMO_MAX, `메모는 ${REVISION_MEMO_MAX}자까지 쓸 수 있어요.`),
      })
      .parse({ revisionId, decision, memo });
    const provider = providerOf(doc, await repo.settings());
    const result = await decideRevision(repo, doc, { ...parsed, by: "provider", provider });
    if (!result.ok) return result;
    await repo.addEvent({
      document_id: id,
      kind: "revision",
      detail: { action: parsed.decision, seq: result.revision.seq, by: "provider" },
    });
    return { ok: true };
  } catch (error) {
    return revisionFailure(error);
  }
}

const settingsSchema = z.object({
  company_name: z.string().trim().min(1).max(60),
  representative: z.string().trim().min(1).max(30),
  email: z.string().trim().max(120),
  phone: z.string().trim().max(40),
  address: z.string().trim().max(200),
  business_number: z
    .string()
    .trim()
    .max(20)
    .refine((v) => v === "" || /^\d{3}-?\d{2}-?\d{5}$/.test(v), "사업자등록번호는 000-00-00000 형식이에요."),
  deposit_percent: z.coerce.number().int().min(0).max(100),
  warranty_months: z.coerce.number().int().min(0).max(60),
  court: z.string().trim().min(1).max(40),
  quote_valid_days: z.coerce.number().int().min(1).max(365),
  // 0011 입금 계좌 (all three optional; printed only when bank + number are set).
  bank_name: z.string().trim().max(40, "은행 이름은 40자까지예요.").default(""),
  bank_account: z
    .string()
    .trim()
    .max(40)
    .refine((v) => v === "" || /^[0-9][0-9 -]{4,38}[0-9]$/.test(v), "계좌번호는 숫자와 하이픈(-)으로 적어 주세요.")
    .default(""),
  bank_holder: z.string().trim().max(60, "예금주는 60자까지예요.").default(""),
  // 0013 업태·종목 + 새 견적서 비고에 채우는 기본 견적 조건.
  business_type: z.string().trim().max(60, "업태는 60자까지예요.").default(""),
  business_item: z.string().trim().max(100, "종목은 100자까지예요.").default(""),
  quote_terms: z.string().trim().max(3000, "기본 견적 조건은 3,000자까지예요.").default(""),
});

export type SettingsInput = z.input<typeof settingsSchema>;

export async function saveSettings(raw: SettingsInput): Promise<Ok<{ settings: DocumentSettingsRow }> | Fail> {
  try {
    const { repo } = await context();
    const parsed = settingsSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "입력값을 확인해 주세요." };
    const value = parsed.data;
    const bn = value.business_number.replace(/\D/g, "");
    const business_number = bn ? `${bn.slice(0, 3)}-${bn.slice(3, 5)}-${bn.slice(5)}` : "";
    const settings = await repo.saveSettings({ ...value, business_number });
    return { ok: true, settings };
  } catch (error) {
    return failure(error);
  }
}

/** PLUCK's signature / 도장 (PNG ≤ 300KB). null removes it from future sends. */
export async function saveSeal(dataUrl: string | null): Promise<Ok<{ settings: DocumentSettingsRow }> | Fail> {
  try {
    const { repo } = await context();
    if (dataUrl === null) {
      return { ok: true, settings: await repo.saveSettings({ signature_path: null }) };
    }
    const png = decodeSignaturePng(dataUrl);
    if (!png.ok) return { ok: false, error: png.error };
    const filePath = `provider/seal-${Date.now()}.png`;
    await repo.putFile(filePath, png.bytes);
    return { ok: true, settings: await repo.saveSettings({ signature_path: filePath }) };
  } catch (error) {
    return failure(error);
  }
}

const FILE_PATH_KEY = { "business-cert": "business_cert_path", bankbook: "bankbook_path" } as const;

/**
 * 플럭 사업자등록증·통장 사본 (0011): PDF / PNG / JPEG ≤ 4MB, type from the magic bytes.
 * A new upload gets a new path (provider/<kind>-<ts>.<ext>); file = null removes it from the
 * public page. Old files stay in Storage (never served once the path is replaced).
 */
export async function saveProviderFile(
  kind: ProviderFileKind,
  data: FormData | null,
): Promise<Ok<{ settings: DocumentSettingsRow }> | Fail> {
  try {
    const { repo } = await context();
    if (!PROVIDER_FILE_KINDS.includes(kind)) return { ok: false, error: "알 수 없는 파일 종류예요." };
    const key = FILE_PATH_KEY[kind];
    if (data === null) return { ok: true, settings: await repo.saveSettings({ [key]: null }) };
    const file = data.get("file");
    if (!(file instanceof File) || file.size === 0) return { ok: false, error: "파일을 골라 주세요." };
    if (file.size > PROVIDER_FILE_MAX_BYTES) {
      return { ok: false, error: `${PROVIDER_FILE_LABELS[kind]} 파일은 ${PROVIDER_FILE_MAX_BYTES / 1024 / 1024}MB 이하여야 해요.` };
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    const ext = sniffProviderFile(bytes);
    if (!ext) return { ok: false, error: "PDF, PNG, JPG 파일만 올릴 수 있어요." };
    const filePath = `provider/${kind}-${Date.now()}.${ext}`;
    await repo.putFile(filePath, bytes, PROVIDER_FILE_TYPES[ext]);
    return { ok: true, settings: await repo.saveSettings({ [key]: filePath }) };
  } catch (error) {
    return failure(error);
  }
}

function copyContent(doc: DocumentRow, validDays = 30): DocInsert {
  return {
    kind: doc.kind,
    client_id: doc.client_id,
    project_id: doc.project_id,
    quote_id: doc.quote_id,
    title: doc.title,
    recipient_company: doc.recipient_company,
    recipient_name: doc.recipient_name,
    recipient_email: doc.recipient_email,
    recipient_phone: doc.recipient_phone,
    recipient_address: doc.recipient_address,
    recipient_business_number: doc.recipient_business_number ?? "",
    issue_date: todayKst(),
    valid_until: doc.kind === "quote" ? addDays(todayKst(), validDays) : null,
    term_start: doc.term_start,
    term_end: doc.term_end,
    items: doc.items,
    subtotal: doc.subtotal,
    vat: doc.vat,
    total: doc.total,
    notes: doc.notes,
    payment_terms: doc.payment_terms,
    body: doc.body,
    options: doc.options,
    annexes: doc.annexes,
    quote_options: doc.quote_options,
  };
}

type AnnexInput = z.infer<typeof annexSchema>;

/** Browser annex list → stored annexes (sanitized text, rebuilt quote snapshots). */
async function buildAnnexes(repo: DocRepo, list: AnnexInput[], self: DocumentRow): Promise<DocumentAnnex[]> {
  const seen = new Set<string>();
  const annexes: DocumentAnnex[] = list.map((a) => {
    let aid = a.id && /^[\w-]{1,64}$/.test(a.id) ? a.id : randomUUID();
    if (seen.has(aid)) aid = randomUUID();
    seen.add(aid);
    return {
      id: aid,
      title: a.title,
      kind: a.kind,
      body: normalizeRich(a.body, 30000),
      quote:
        a.kind === "quote"
          ? {
              ...annexQuoteFrom(self, null),
              quote_id: a.quote?.quote_id ?? null,
              option_id: a.quote?.option_id ?? null,
            }
          : null,
    };
  });
  return refreshAnnexes(repo, annexes, self);
}

/** Re-read each "견적서 첨부" source (the linked quote, or the contract's own items). */
async function refreshAnnexes(repo: DocRepo, annexes: DocumentAnnex[], self: DocumentRow): Promise<DocumentAnnex[]> {
  const cache = new Map<string, DocumentRow | null>();
  const out: DocumentAnnex[] = [];
  for (const annex of annexes) {
    if (annex.kind !== "quote") {
      out.push({ ...annex, quote: null });
      continue;
    }
    const ref = annex.quote ?? null;
    if (!ref?.quote_id) {
      out.push({ ...annex, quote: annexQuoteFrom(self, null) });
      continue;
    }
    if (!cache.has(ref.quote_id)) cache.set(ref.quote_id, await repo.get(ref.quote_id).catch(() => null));
    const source = cache.get(ref.quote_id);
    if (!source || source.kind !== "quote") {
      // Source quote deleted: keep the last snapshot rather than silently emptying the annex.
      out.push(annex);
      continue;
    }
    out.push({ ...annex, quote: annexQuoteFrom(source, ref.option_id ?? null) });
  }
  return out;
}
