"use server";

import { z } from "zod";
import { getAdmin } from "@/lib/crm/auth";
import {
  addDays,
  autoDepositPercent,
  autoPaymentTerms,
  computeTotals,
  depositFromTerms,
  itemAmount,
  planDeposit,
  planOf,
  todayKst,
} from "@/lib/documents/format";
import { adminRepo, type DocInsert } from "@/lib/documents/repo";
import {
  applyProviderSignature,
  decodeSignaturePng,
  paperSignatures,
  pngDataUrl,
  providerFromSettings,
  publicUrl,
} from "@/lib/documents/service";
import { contractTemplate } from "@/lib/documents/template";
import type {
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
};

export async function loadDocumentDetail(id: string): Promise<Ok<DocumentDetail> | Fail> {
  try {
    const { repo } = await context();
    const [rows, events] = await Promise.all([repo.signatures(id), repo.events(id)]);
    return {
      ok: true,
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
  recipient_address: text(200),
  issue_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  valid_until: date,
  term_start: date,
  term_end: date,
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1, "품목 이름을 입력해 주세요.").max(120),
        description: text(500),
        qty: z.coerce.number().min(0).max(1_000_000),
        unit: text(10),
        unit_price: z.coerce.number().min(0).max(1_000_000_000_000),
      }),
    )
    .max(80),
  notes: text(4000),
  payment_terms: text(2000),
  body: text(60000),
  options: z
    .object({
      deposit_percent: z.coerce.number().int().min(0).max(100).optional(),
      warranty_months: z.coerce.number().int().min(0).max(60).optional(),
      court: z.string().trim().max(40).optional(),
      payment_plan: z.enum(["auto", "100", "70", "50", "custom"]).optional(),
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
    const { id, ...fields } = input;
    const row = { ...fields, items, ...totals };
    if (row.kind === "quote") {
      // 결제 조건 rule (공급가 500만원 미만 = 선금 100%) is applied here too, so the saved
      // terms always match the saved totals when the plan is "auto".
      const plan = row.options.payment_plan ?? planOf(row.payment_terms, totals.subtotal);
      if (plan === "auto") row.payment_terms = autoPaymentTerms(totals.subtotal);
      const deposit = planDeposit(plan, totals.subtotal, row.payment_terms);
      row.options = { payment_plan: plan, ...(deposit === null ? {} : { deposit_percent: deposit }) };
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
    const doc = await repo.update(
      id,
      { status: "sent", sent_at: new Date().toISOString(), provider },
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

/** "계약서 만들기": client, items and totals from the quote + the default contract template. */
export async function contractFromQuote(quoteId: string): Promise<Ok<{ doc: DocumentRow }> | Fail> {
  try {
    const { repo } = await context();
    const quote = await repo.get(quoteId);
    if (!quote || quote.kind !== "quote") return { ok: false, error: "견적서를 찾지 못했어요." };
    const settings = await repo.settings();
    const provider = providerFromSettings(settings);
    // 선금 % follows the quote's payment plan (100 / 70 / 50), not the settings default.
    const deposit =
      quote.options.deposit_percent ??
      depositFromTerms(quote.payment_terms) ??
      autoDepositPercent(quote.subtotal);
    const options = {
      deposit_percent: deposit,
      warranty_months: settings.warranty_months,
      court: settings.court,
    };
    const title = quote.title || "외주 개발";
    const doc = await repo.insert({
      ...copyContent(quote),
      kind: "contract",
      quote_id: quote.id,
      title: title.slice(0, 120),
      issue_date: todayKst(),
      valid_until: null,
      notes: "",
      payment_terms: "",
      options,
      body: contractTemplate({
        providerName: provider.company_name,
        clientName: quote.recipient_company || quote.recipient_name,
        title: quote.title,
        total: quote.total,
        depositPercent: options.deposit_percent,
        warrantyMonths: options.warranty_months,
        court: options.court,
        termStart: null,
        termEnd: null,
      }),
    });
    return { ok: true, doc };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteDraft(id: string): Promise<Ok<object> | Fail> {
  try {
    const { repo } = await context();
    const doc = await repo.get(id);
    if (!doc) return { ok: true };
    if (doc.status !== "draft") return { ok: false, error: "발송된 문서는 지울 수 없어요. 무효 처리해 주세요." };
    await repo.remove(id);
    return { ok: true };
  } catch (error) {
    return failure(error);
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
  };
}
