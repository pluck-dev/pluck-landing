import "server-only";
import { autoDepositPercent, depositFromTerms } from "@/lib/documents/format";
import type { DocRepo } from "@/lib/documents/repo";
import type {
  ClientRow,
  DocumentRow,
  ProjectPaymentRow,
  ProjectRow,
  ProjectStatus,
} from "@/lib/supabase/types";
import { addDaysIso, warrantyUntil } from "./dates";
import { isUniqueViolation, type ProjectStore } from "./store";

/**
 * 서명된 계약서 → 프로젝트 (오너: "계약서가 승인되면 프로젝트관리에서 프로젝트 관리까지").
 *
 * Runs right after the client signs (/d/[token] signDocument, service role) and from the
 * admin "프로젝트 만들기/열기" button (session client). Idempotent:
 *
 * - The project is found by projects.contract_id = this contract, else documents.project_id
 *   (the owner linked it by hand), else the previous version's / source quote's project.
 *   Otherwise a new one is inserted with contract_id set — a unique index, so a race
 *   between the signature and the button can't make two.
 * - The contract's fields (dates, amount, 하자보수, status) and its payment rows are applied
 *   only the first time this contract meets this project (project.contract_id !== doc.id).
 *   After that the button just opens the project, so owner edits are never overwritten.
 * - Payment rows carry schedule_key "<contract id>:deposit|balance" (unique). A newer
 *   contract version (re-sign) takes over the older contract's *unpaid* rows of the same
 *   kind; paid rows are left alone and that kind isn't added again.
 *
 * Status rule: only from 기획(planning)/계약(contract) — a project already in progress,
 * review, done, etc. keeps its status. Start date in the future → 계약(contract, 착수 전),
 * otherwise 진행 중(in_progress).
 */

export type ContractPlan = {
  name: string;
  start_date: string | null;
  due_date: string | null;
  contract_amount: number;
  warranty_months: number;
  deposit_percent: number;
  signed_on: string;
  payments: { kind: "deposit" | "balance"; label: "선금" | "잔금"; amount: number; due_date: string | null; note: string }[];
};

const kstDateOf = (iso: string) => new Date(Date.parse(iso) + 9 * 3600_000).toISOString().slice(0, 10);

/** Pure: what the contract says about the project. */
export function planFromContract(doc: DocumentRow, defaultWarrantyMonths: number): ContractPlan {
  const total = Math.max(0, Math.round(Number(doc.total) || 0));
  const raw = doc.options?.deposit_percent ?? depositFromTerms(doc.payment_terms ?? "") ?? autoDepositPercent(Number(doc.subtotal));
  const pct = Math.min(100, Math.max(0, Math.round(Number(raw))));
  const deposit = Math.round((total * pct) / 100);
  const signedOn = kstDateOf(doc.signed_at ?? new Date().toISOString());
  const payments: ContractPlan["payments"] = [];
  if (pct > 0) {
    payments.push({
      kind: "deposit",
      label: "선금",
      amount: deposit,
      due_date: addDaysIso(signedOn, 7),
      note: `선금 ${pct}% · 계약일로부터 7일 이내`,
    });
  }
  if (pct < 100) {
    payments.push({
      kind: "balance",
      label: "잔금",
      amount: total - deposit,
      due_date: doc.term_end,
      note: `잔금 ${100 - pct}% · 검수 완료 후 7일`,
    });
  }
  return {
    name: (doc.title || `${doc.recipient_company || doc.recipient_name || "고객"} 프로젝트`).slice(0, 120),
    start_date: doc.term_start,
    due_date: doc.term_end,
    contract_amount: total,
    warranty_months: Math.min(120, Math.max(0, Math.round(Number(doc.options?.warranty_months ?? defaultWarrantyMonths)))),
    deposit_percent: pct,
    signed_on: signedOn,
    payments,
  };
}

export function statusAfterContract(current: ProjectStatus | null, startDate: string | null, today: string): ProjectStatus | null {
  if (current && current !== "planning" && current !== "contract") return null;
  const next: ProjectStatus = startDate && startDate > today ? "contract" : "in_progress";
  return next === current ? null : next;
}

export type SyncResult = {
  project: ProjectRow;
  client: ClientRow | null;
  payments: ProjectPaymentRow[];
  /** true = a new project was inserted; applied = contract fields/payments were applied now. */
  created: boolean;
  applied: boolean;
};

async function resolveClient(store: ProjectStore, doc: DocumentRow, quote: DocumentRow | null) {
  for (const id of [doc.client_id, quote?.client_id]) {
    if (!id) continue;
    const [client] = await store.select("clients", { id });
    if (client) return client;
  }
  const email = doc.recipient_email?.trim().toLowerCase();
  if (email) {
    const [client] = await store.select("clients", { email }, { order: [{ column: "created_at" }], limit: 1 });
    if (client) return client;
  }
  return store.insert("clients", {
    name: (doc.recipient_name || doc.recipient_company || "고객").slice(0, 80),
    company: doc.recipient_company?.slice(0, 80) || null,
    email: email || null,
    phone: doc.recipient_phone?.slice(0, 30) || null,
  });
}

async function findProject(store: ProjectStore, docs: DocRepo, doc: DocumentRow, quote: DocumentRow | null) {
  const [byContract] = await store.select("projects", { contract_id: doc.id });
  if (byContract) return byContract;
  const previous = doc.supersedes_id ? await docs.get(doc.supersedes_id) : null;
  for (const id of [doc.project_id, previous?.project_id, quote?.project_id]) {
    if (!id) continue;
    const [project] = await store.select("projects", { id });
    if (project) return project;
  }
  return null;
}

export async function syncProjectFromContract(
  store: ProjectStore,
  docs: DocRepo,
  doc: DocumentRow,
  actor: string,
  today: string,
): Promise<SyncResult> {
  if (doc.kind !== "contract" || doc.status !== "signed") {
    throw new Error("서명이 끝난 계약서만 프로젝트로 만들 수 있어요.");
  }
  const settings = await docs.settings();
  const plan = planFromContract(doc, settings.warranty_months ?? 3);
  const quote = doc.quote_id ? await docs.get(doc.quote_id) : null;

  let project = await findProject(store, docs, doc, quote);
  let client: ClientRow | null = null;
  let created = false;

  if (!project) {
    client = await resolveClient(store, doc, quote);
    try {
      project = await store.insert("projects", {
        client_id: client.id,
        name: plan.name,
        type: "other",
        status: statusAfterContract(null, plan.start_date, today) ?? "in_progress",
        contract_id: doc.id,
        start_date: plan.start_date ?? plan.signed_on,
        due_date: plan.due_date,
        contract_amount: plan.contract_amount,
        warranty_months: plan.warranty_months,
        warranty_until: warrantyUntil({ due_date: plan.due_date }, plan.warranty_months),
      });
      created = true;
    } catch (error) {
      // Someone else (signature vs. button) created it a moment ago.
      if (!isUniqueViolation(error)) throw error;
      [project] = await store.select("projects", { contract_id: doc.id });
      if (!project) throw error;
    }
  }

  const applied = created || project.contract_id !== doc.id;
  if (applied && !created) {
    const status = statusAfterContract(project.status, plan.start_date, today);
    const due = plan.due_date ?? project.due_date;
    const [next] = await store.update(
      "projects",
      { id: project.id },
      {
        contract_id: doc.id,
        start_date: plan.start_date ?? project.start_date ?? plan.signed_on,
        due_date: due,
        contract_amount: plan.contract_amount,
        warranty_months: plan.warranty_months,
        warranty_until: warrantyUntil({ accepted_on: project.accepted_on, due_date: due }, plan.warranty_months),
        ...(status ? { status } : {}),
      },
    );
    project = next ?? project;
  }

  if (applied) await applyPayments(store, project.id, doc, plan);

  // Link the documents to the project (and the client) — allowed on signed documents.
  if (doc.project_id !== project.id || !doc.client_id) {
    await docs.update(doc.id, { project_id: project.id, client_id: doc.client_id ?? project.client_id });
  }
  if (quote && (!quote.project_id || !quote.client_id)) {
    await docs.update(quote.id, { project_id: quote.project_id ?? project.id, client_id: quote.client_id ?? project.client_id });
  }

  if (applied) {
    await store
      .insert("activity_log", {
        actor,
        entity: "project",
        entity_id: project.id,
        action: created ? "created_from_contract" : "contract_linked",
        detail: { document_id: doc.id, number: doc.number, title: doc.title, project_id: project.id },
      })
      .catch((error) => console.error("[projects] activity log failed", (error as Error).message));
  }

  const [fresh] = await store.select("projects", { id: project.id });
  if (!client) client = (await store.select("clients", { id: project.client_id }))[0] ?? null;
  const payments = await store.select("project_payments", { project_id: project.id });
  return { project: fresh ?? project, client, payments, created, applied };
}

async function applyPayments(store: ProjectStore, projectId: string, doc: DocumentRow, plan: ContractPlan) {
  const existing = await store.select("project_payments", { project_id: projectId });
  for (const p of plan.payments) {
    const key = `${doc.id}:${p.kind}`;
    if (existing.some((row) => row.schedule_key === key)) continue;
    const row = {
      label: p.label,
      amount: p.amount,
      due_date: p.due_date,
      note: p.note,
      document_id: doc.id,
      schedule_key: key,
    };
    // Same kind from an older contract (re-sign / new version).
    const older = existing.filter((r) => r.schedule_key?.endsWith(`:${p.kind}`));
    if (older.some((r) => r.paid_at)) continue;
    if (older.length) {
      await store.update("project_payments", { id: older[0].id }, row);
      continue;
    }
    try {
      await store.insert("project_payments", { project_id: projectId, ...row });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }
}
