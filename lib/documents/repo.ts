import "server-only";
import { randomBytes, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServiceClient } from "@/lib/supabase/admin";
import { isCrmFixture } from "@/lib/supabase/env";
import type {
  Database,
  DocumentEventKind,
  DocumentEventRow,
  DocumentRevisionRow,
  DocumentRow,
  DocumentSettingsRow,
  DocumentSignatureRow,
  DocumentStatus,
  Json,
  RevisionParty,
  RevisionStatus,
} from "@/lib/supabase/types";
import { DEFAULT_PROVIDER, DEFAULT_QUOTE_TERMS } from "./format";

/**
 * Data access for 견적서·계약서. Two implementations behind one interface:
 * - Supabase (production): tables from 0005_documents.sql, images in the private
 *   document-files bucket. Admin calls pass the cookie-session client (RLS applies);
 *   public /d/[token] code passes the service client after validating the token.
 * - Fixture (`CRM_FIXTURE=1 npm run dev` only): a JSON file in the OS temp dir, so the
 *   whole flow (create → send → sign → PDF) can be exercised without the database.
 *   It mirrors the DB guards (draft-only edits, frozen signed content).
 */

export const DOCUMENT_BUCKET = "document-files";

export type DocInsert = Partial<DocumentRow> & Pick<DocumentRow, "kind">;
export type DocPatch = Partial<Omit<DocumentRow, "id" | "created_at">>;
export type EventInsert = {
  document_id: string | null;
  kind: DocumentEventKind;
  ip_hash?: string | null;
  user_agent?: string | null;
  detail?: Json;
};

export type RevisionInsert = Pick<
  DocumentRevisionRow,
  "document_id" | "author" | "author_name" | "body_before" | "body_after" | "memo" | "ip_hash" | "user_agent"
>;
/** A decision other than accept (accept goes through acceptRevision, which also applies it). */
export type RevisionDecision = {
  status: Exclude<RevisionStatus, "pending" | "accepted">;
  decided_by: RevisionParty;
  decision_memo: string;
};

/** Narrows countEvents: one document, and/or events whose detail.reason matches. */
export type EventFilter = { documentId?: string; reason?: string };

export interface DocRepo {
  readonly fixture: boolean;
  list(): Promise<DocumentRow[]>;
  get(id: string): Promise<DocumentRow | null>;
  byToken(token: string): Promise<DocumentRow | null>;
  insert(row: DocInsert): Promise<DocumentRow>;
  /** Conditional update; null when no row matched (e.g. status changed meanwhile). */
  update(id: string, patch: DocPatch, statusIn?: DocumentStatus[]): Promise<DocumentRow | null>;
  remove(id: string): Promise<void>;
  settings(): Promise<DocumentSettingsRow>;
  saveSettings(patch: Partial<DocumentSettingsRow>): Promise<DocumentSettingsRow>;
  signatures(documentId: string): Promise<DocumentSignatureRow[]>;
  addSignature(row: Omit<DocumentSignatureRow, "id" | "created_at">): Promise<DocumentSignatureRow>;
  addEvent(event: EventInsert): Promise<void>;
  countEvents(ipHash: string, kinds: DocumentEventKind[], sinceIso: string, filter?: EventFilter): Promise<number>;
  events(documentId: string): Promise<DocumentEventRow[]>;
  /** Upload a new file (never overwrites). contentType defaults to PNG (signatures, seals). */
  putFile(filePath: string, bytes: Buffer, contentType?: string): Promise<void>;
  getFile(filePath: string): Promise<Buffer | null>;
  /** 0007 문구 수정 history, oldest first. [] when the table doesn't exist yet. */
  revisions(documentId: string): Promise<DocumentRevisionRow[]>;
  /** New pending proposal. Fails if one is pending, the body moved on, or the contract can't be revised. */
  addRevision(row: RevisionInsert): Promise<DocumentRevisionRow>;
  /** Reject / withdraw / supersede a pending revision; null when it was no longer pending. */
  decideRevision(id: string, decision: RevisionDecision): Promise<DocumentRevisionRow | null>;
  /**
   * Accept a pending revision and apply its body (body_revision + 1) in one transaction;
   * with contentHash, also adds a provider seal row for the new content. Returns the new body_revision.
   */
  acceptRevision(id: string, decidedBy: RevisionParty, memo: string, contentHash: string | null): Promise<number>;
}

const DEFAULT_SETTINGS: DocumentSettingsRow = {
  id: 1,
  updated_at: new Date(0).toISOString(),
  ...DEFAULT_PROVIDER,
  signature_path: null,
  deposit_percent: 50,
  warranty_months: 3,
  court: "서울중앙지방법원",
  quote_valid_days: 30,
  bank_name: "",
  bank_account: "",
  bank_holder: "",
  business_cert_path: null,
  bankbook_path: null,
  business_type: "",
  business_item: "",
  quote_terms: DEFAULT_QUOTE_TERMS,
};

/** 0011/0013 columns are absent before the migration (and in older fixture files) → empty / default terms. */
function normalizeSettings(row: DocumentSettingsRow): DocumentSettingsRow {
  return {
    ...row,
    bank_name: row.bank_name ?? "",
    bank_account: row.bank_account ?? "",
    bank_holder: row.bank_holder ?? "",
    business_cert_path: row.business_cert_path ?? null,
    bankbook_path: row.bankbook_path ?? null,
    business_type: row.business_type ?? "",
    business_item: row.business_item ?? "",
    quote_terms: row.quote_terms ?? DEFAULT_QUOTE_TERMS,
  };
}

function normalize(row: DocumentRow): DocumentRow {
  return {
    ...row,
    subtotal: Number(row.subtotal),
    vat: Number(row.vat),
    total: Number(row.total),
    items: Array.isArray(row.items) ? row.items : [],
    options: row.options ?? {},
    // 0006 columns: absent before the migration is applied → same as "none".
    annexes: Array.isArray(row.annexes) ? row.annexes : [],
    quote_options: Array.isArray(row.quote_options) ? row.quote_options : null,
    selected_option: row.selected_option ?? null,
    // 0007 column: absent before the migration → as sent.
    body_revision: Number(row.body_revision ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Supabase
// ---------------------------------------------------------------------------

/** 0007 not applied yet: table / RPC unknown to Postgres or to PostgREST's schema cache. */
function missingRevisionSchema(error: { message: string; code?: string } | null) {
  if (!error) return false;
  if (["42P01", "42883", "PGRST202", "PGRST205"].includes(error.code ?? "")) return true;
  return /could not find the (table|function)/i.test(error.message);
}

type Client = SupabaseClient<Database>;

class SupabaseRepo implements DocRepo {
  readonly fixture = false;
  constructor(
    private db: Client,
    private storage: Client | null,
  ) {}

  private fail(what: string, error: { message: string; code?: string } | null): never {
    if (error?.code === "42P01" || /relation .* does not exist|schema cache/i.test(error?.message ?? "")) {
      throw new Error("문서 테이블이 아직 없어요. supabase/migrations/0005_documents.sql 을 먼저 적용해 주세요.");
    }
    throw new Error(`${what}: ${error?.message ?? "unknown error"}`);
  }

  async list() {
    const { data, error } = await this.db
      .from("documents")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(2000);
    if (error) this.fail("문서 목록", error);
    return (data ?? []).map(normalize);
  }

  async get(id: string) {
    const { data, error } = await this.db.from("documents").select("*").eq("id", id).maybeSingle();
    if (error) this.fail("문서", error);
    return data ? normalize(data) : null;
  }

  async byToken(token: string) {
    const { data, error } = await this.db
      .from("documents")
      .select("*")
      .eq("public_token", token)
      .maybeSingle();
    if (error) this.fail("문서", error);
    return data ? normalize(data) : null;
  }

  async insert(row: DocInsert) {
    const { data, error } = await this.db.from("documents").insert(row).select("*").single();
    if (error) this.fail("문서 저장", error);
    return normalize(data);
  }

  async update(id: string, patch: DocPatch, statusIn?: DocumentStatus[]) {
    let query = this.db.from("documents").update(patch).eq("id", id);
    if (statusIn) query = query.in("status", statusIn);
    const { data, error } = await query.select("*").maybeSingle();
    if (error) this.fail("문서 저장", error);
    return data ? normalize(data) : null;
  }

  async remove(id: string) {
    const { error } = await this.db.from("documents").delete().eq("id", id);
    if (error) this.fail("문서 삭제", error);
  }

  async settings() {
    const { data, error } = await this.db.from("document_settings").select("*").eq("id", 1).maybeSingle();
    if (error) this.fail("문서 설정", error);
    return normalizeSettings(data ?? DEFAULT_SETTINGS);
  }

  async saveSettings(patch: Partial<DocumentSettingsRow>) {
    const { data, error } = await this.db
      .from("document_settings")
      .upsert({ ...patch, id: 1, updated_at: new Date().toISOString() })
      .select("*")
      .single();
    if (error) this.fail("문서 설정 저장", error);
    return normalizeSettings(data);
  }

  async signatures(documentId: string) {
    const { data, error } = await this.db
      .from("document_signatures")
      .select("*")
      .eq("document_id", documentId)
      .order("signed_at");
    if (error) this.fail("서명", error);
    return data ?? [];
  }

  async addSignature(row: Omit<DocumentSignatureRow, "id" | "created_at">) {
    const { data, error } = await this.db.from("document_signatures").insert(row).select("*").single();
    if (error) this.fail("서명 저장", error);
    return data;
  }

  async addEvent(event: EventInsert) {
    const { error } = await this.db.from("document_events").insert({ detail: {}, ...event });
    if (error) console.error("[documents] event log failed", error.message);
  }

  async countEvents(ipHash: string, kinds: DocumentEventKind[], sinceIso: string, filter?: EventFilter) {
    let query = this.db
      .from("document_events")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .in("kind", kinds)
      .gte("created_at", sinceIso);
    if (filter?.documentId) query = query.eq("document_id", filter.documentId);
    if (filter?.reason) query = query.contains("detail", { reason: filter.reason });
    const { count, error } = await query;
    if (error) return 0;
    return count ?? 0;
  }

  async events(documentId: string) {
    const { data, error } = await this.db
      .from("document_events")
      .select("*")
      .eq("document_id", documentId)
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) this.fail("기록", error);
    return data ?? [];
  }

  private bucket() {
    if (!this.storage) throw new Error("SUPABASE_SERVICE_ROLE_KEY 가 없어 파일을 다룰 수 없어요.");
    return this.storage.storage.from(DOCUMENT_BUCKET);
  }

  async putFile(filePath: string, bytes: Buffer, contentType = "image/png") {
    const { error } = await this.bucket().upload(filePath, bytes, {
      contentType,
      upsert: false,
    });
    if (error) throw new Error(`파일 저장: ${error.message}`);
  }

  async getFile(filePath: string) {
    const { data, error } = await this.bucket().download(filePath);
    if (error || !data) return null;
    return Buffer.from(await data.arrayBuffer());
  }

  private revisionFail(what: string, error: { message: string; code?: string } | null): never {
    if (missingRevisionSchema(error)) {
      throw new Error("문구 수정 기능은 supabase/migrations/0007_document_revisions.sql 을 적용해야 쓸 수 있어요.");
    }
    throw new Error(`${what}: ${error?.message ?? "unknown error"}`);
  }

  async revisions(documentId: string) {
    const { data, error } = await this.db
      .from("document_revisions")
      .select("*")
      .eq("document_id", documentId)
      .order("seq");
    if (error) {
      // Before 0007 is applied the page must keep working exactly as before.
      if (missingRevisionSchema(error)) return [];
      this.revisionFail("수정 기록", error);
    }
    return data ?? [];
  }

  async addRevision(row: RevisionInsert) {
    // seq is assigned by the insert trigger (the 1 here only satisfies the NOT NULL type).
    const { data, error } = await this.db
      .from("document_revisions")
      .insert({ ...row, seq: 1 })
      .select("*")
      .single();
    if (error) this.revisionFail("수정 제안 저장", error);
    return data;
  }

  async decideRevision(id: string, decision: RevisionDecision) {
    const { data, error } = await this.db
      .from("document_revisions")
      .update(decision)
      .eq("id", id)
      .eq("status", "pending")
      .select("*")
      .maybeSingle();
    if (error) this.revisionFail("수정 제안 처리", error);
    return data ?? null;
  }

  async acceptRevision(id: string, decidedBy: RevisionParty, memo: string, contentHash: string | null) {
    const { data, error } = await this.db.rpc("document_revision_accept", {
      p_revision: id,
      p_decided_by: decidedBy,
      p_decision_memo: memo,
      p_content_hash: contentHash,
    });
    if (error) this.revisionFail("수정 반영", error);
    return Number(data);
  }
}

// ---------------------------------------------------------------------------
// Fixture (dev only)
// ---------------------------------------------------------------------------

type FixtureData = {
  documents: DocumentRow[];
  settings: DocumentSettingsRow;
  signatures: DocumentSignatureRow[];
  events: DocumentEventRow[];
  revisions?: DocumentRevisionRow[];
  counters: Record<string, number>;
  files: Record<string, string>;
};

const FIXTURE_FILE = path.join(/*turbopackIgnore: true*/ os.tmpdir(), "pluck-documents-fixture.json");

const CONTENT_KEYS: (keyof DocumentRow)[] = [
  "kind", "number", "version", "title", "recipient_company", "recipient_name",
  "recipient_email", "recipient_phone", "recipient_address", "recipient_business_number", "issue_date", "valid_until",
  "term_start", "term_end", "items", "subtotal", "vat", "total", "currency", "notes",
  "payment_terms", "body", "options", "annexes", "quote_options", "public_token",
];

class FixtureRepo implements DocRepo {
  readonly fixture = true;

  private async read(): Promise<FixtureData> {
    try {
      return JSON.parse(await fs.readFile(/*turbopackIgnore: true*/ FIXTURE_FILE, "utf8")) as FixtureData;
    } catch {
      return { documents: [], settings: DEFAULT_SETTINGS, signatures: [], events: [], counters: {}, files: {} };
    }
  }

  private async write(data: FixtureData) {
    await fs.writeFile(/*turbopackIgnore: true*/ FIXTURE_FILE, JSON.stringify(data), "utf8");
  }

  async list() {
    const d = await this.read();
    return [...d.documents].map(normalize).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async get(id: string) {
    const doc = (await this.read()).documents.find((x) => x.id === id);
    return doc ? normalize(doc) : null;
  }

  async byToken(token: string) {
    const doc = (await this.read()).documents.find((x) => x.public_token === token);
    return doc ? normalize(doc) : null;
  }

  async insert(row: DocInsert) {
    const d = await this.read();
    const now = new Date().toISOString();
    const issue = row.issue_date ?? now.slice(0, 10);
    let number = row.number ?? null;
    if (!number) {
      // Same shape as the DB trigger (0008): PQ26-7K3X-9M2A, never reused.
      do number = randomDocumentNumber(row.kind, issue);
      while (d.documents.some((x) => x.number === number));
    }
    if (d.documents.some((x) => x.number === number && x.version === (row.version ?? 1))) {
      throw new Error("문서 저장: duplicate number/version");
    }
    const doc: DocumentRow = {
      id: randomUUID(),
      created_at: now,
      updated_at: now,
      version: 1,
      status: "draft",
      client_id: null,
      project_id: null,
      quote_id: null,
      supersedes_id: null,
      superseded_by: null,
      title: "",
      recipient_company: "",
      recipient_name: "",
      recipient_email: "",
      recipient_phone: "",
      recipient_address: "",
      recipient_business_number: "",
      issue_date: issue,
      valid_until: null,
      term_start: null,
      term_end: null,
      items: [],
      subtotal: 0,
      vat: 0,
      total: 0,
      currency: "KRW",
      notes: "",
      payment_terms: "",
      body: "",
      body_revision: 0,
      options: {},
      annexes: [],
      quote_options: null,
      selected_option: null,
      provider: null,
      public_token: randomBytes(24).toString("base64url"),
      view_count: 0,
      sent_at: null,
      viewed_at: null,
      last_viewed_at: null,
      signed_at: null,
      voided_at: null,
      content_hash: null,
      signed_snapshot: null,
      ...row,
      number,
    } as DocumentRow;
    d.documents.push(doc);
    await this.write(d);
    return doc;
  }

  async update(id: string, patch: DocPatch, statusIn?: DocumentStatus[]) {
    const d = await this.read();
    const i = d.documents.findIndex((x) => x.id === id);
    if (i < 0) return null;
    const old = d.documents[i];
    if (statusIn && !statusIn.includes(old.status)) return null;
    const next = { ...old, ...patch, updated_at: new Date().toISOString() } as DocumentRow;
    const changed = CONTENT_KEYS.some((k) => JSON.stringify(old[k]) !== JSON.stringify(next[k]));
    if (old.status !== "draft" && (changed || JSON.stringify(old.provider) !== JSON.stringify(next.provider))) {
      throw new Error(`문서 저장: document ${old.number} is ${old.status}, its content can no longer change`);
    }
    // selected_option: once, while a sent/viewed document is being signed (0006 trigger).
    if (
      old.status !== "draft" &&
      JSON.stringify(old.selected_option ?? null) !== JSON.stringify(next.selected_option ?? null) &&
      !(["sent", "viewed"].includes(old.status) && next.status === "signed" && !old.selected_option && !old.signed_at)
    ) {
      throw new Error(`문서 저장: document ${old.number} selected option is frozen`);
    }
    // 0007: a sent contract's body only changes through acceptRevision (never here), and
    // signing waits until no revision is pending.
    if ((next.body_revision ?? 0) !== (old.body_revision ?? 0)) {
      throw new Error(`문서 저장: document ${old.number} body_revision only moves with an accepted revision`);
    }
    if (
      next.status === "signed" &&
      old.status !== "signed" &&
      (d.revisions ?? []).some((r) => r.document_id === id && r.status === "pending")
    ) {
      throw new Error(`문서 저장: document ${old.number} has a pending revision; it cannot be signed yet`);
    }
    if (old.status === "void" && next.status !== "void") throw new Error(`문서 저장: document ${old.number} is void`);
    if (old.status === "signed" && !["signed", "void"].includes(next.status)) {
      throw new Error(`문서 저장: document ${old.number} is signed`);
    }
    if (old.signed_at && (next.signed_at !== old.signed_at || next.content_hash !== old.content_hash)) {
      throw new Error(`문서 저장: document ${old.number} signing record is frozen`);
    }
    d.documents[i] = next;
    await this.write(d);
    return next;
  }

  async remove(id: string) {
    const d = await this.read();
    const doc = d.documents.find((x) => x.id === id);
    if (doc?.signed_at) throw new Error("문서 삭제: signed documents cannot be deleted");
    d.documents = d.documents.filter((x) => x.id !== id);
    // Same as the DB (0012): seal rows and revision history go with the unsigned document.
    d.signatures = d.signatures.filter((x) => x.document_id !== id);
    d.events = d.events.filter((x) => x.document_id !== id);
    if (Array.isArray((d as { revisions?: { document_id: string }[] }).revisions)) {
      (d as { revisions: { document_id: string }[] }).revisions = (d as { revisions: { document_id: string }[] }).revisions.filter((x) => x.document_id !== id);
    }
    await this.write(d);
  }

  async settings() {
    return normalizeSettings((await this.read()).settings);
  }

  async saveSettings(patch: Partial<DocumentSettingsRow>) {
    const d = await this.read();
    d.settings = { ...d.settings, ...patch, id: 1, updated_at: new Date().toISOString() };
    await this.write(d);
    return normalizeSettings(d.settings);
  }

  async signatures(documentId: string) {
    return (await this.read()).signatures.filter((s) => s.document_id === documentId);
  }

  async addSignature(row: Omit<DocumentSignatureRow, "id" | "created_at">) {
    const d = await this.read();
    // 0007: one client signature per document; provider rows repeat per applied revision.
    if (row.role === "client" && d.signatures.some((s) => s.document_id === row.document_id && s.role === "client")) {
      throw new Error("서명 저장: duplicate key value violates unique constraint");
    }
    const sig = { ...row, id: randomUUID(), created_at: new Date().toISOString() };
    d.signatures.push(sig);
    await this.write(d);
    return sig;
  }

  async addEvent(event: EventInsert) {
    const d = await this.read();
    d.events.push({
      id: randomUUID(),
      created_at: new Date().toISOString(),
      ip_hash: null,
      user_agent: null,
      detail: {},
      ...event,
    } as DocumentEventRow);
    await this.write(d);
  }

  async countEvents(ipHash: string, kinds: DocumentEventKind[], sinceIso: string, filter?: EventFilter) {
    return (await this.read()).events.filter(
      (e) =>
        e.ip_hash === ipHash &&
        kinds.includes(e.kind) &&
        e.created_at >= sinceIso &&
        (!filter?.documentId || e.document_id === filter.documentId) &&
        (!filter?.reason || (e.detail as { reason?: string } | null)?.reason === filter.reason),
    ).length;
  }

  async events(documentId: string) {
    return (await this.read()).events
      .filter((e) => e.document_id === documentId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  async putFile(filePath: string, bytes: Buffer) {
    const d = await this.read();
    d.files[filePath] = bytes.toString("base64");
    await this.write(d);
  }

  async getFile(filePath: string) {
    const b64 = (await this.read()).files[filePath];
    return b64 ? Buffer.from(b64, "base64") : null;
  }

  // Mirrors the 0007 triggers and document_revision_accept().

  private revisable(d: FixtureData, documentId: string) {
    const doc = d.documents.find((x) => x.id === documentId);
    if (!doc) throw new Error("수정 제안 저장: document not found");
    if (doc.kind !== "contract" || !["sent", "viewed"].includes(doc.status)) {
      throw new Error(`수정 제안 저장: document ${doc.number} is ${doc.status}, its wording can no longer be revised`);
    }
    return doc;
  }

  async revisions(documentId: string) {
    return ((await this.read()).revisions ?? [])
      .filter((r) => r.document_id === documentId)
      .sort((a, b) => a.seq - b.seq);
  }

  async addRevision(row: RevisionInsert) {
    const d = await this.read();
    const doc = this.revisable(d, row.document_id);
    if (row.body_before !== doc.body) throw new Error(`수정 제안 저장: revision of ${doc.number} is based on an outdated body`);
    const list = (d.revisions ??= []);
    const mine = list.filter((r) => r.document_id === row.document_id);
    if (mine.some((r) => r.status === "pending")) {
      throw new Error('수정 제안 저장: duplicate key value violates unique constraint "document_revisions_one_pending"');
    }
    const rev: DocumentRevisionRow = {
      ...row,
      id: randomUUID(),
      created_at: new Date().toISOString(),
      seq: mine.reduce((m, r) => Math.max(m, r.seq), 0) + 1,
      status: "pending",
      decided_by: null,
      decided_at: null,
      decision_memo: "",
    };
    list.push(rev);
    await this.write(d);
    return rev;
  }

  private decide(rev: DocumentRevisionRow, status: Exclude<RevisionStatus, "pending">, by: RevisionParty, memo: string) {
    if ((status === "accepted" || status === "rejected") && by === rev.author) {
      throw new Error(`수정 제안 처리: revision ${rev.seq} cannot be ${status} by its author`);
    }
    if (status === "withdrawn" && by !== rev.author) {
      throw new Error(`수정 제안 처리: only the author withdraws revision ${rev.seq}`);
    }
    rev.status = status;
    rev.decided_by = by;
    rev.decided_at = new Date().toISOString();
    rev.decision_memo = memo;
  }

  async decideRevision(id: string, decision: RevisionDecision) {
    const d = await this.read();
    const rev = (d.revisions ?? []).find((r) => r.id === id);
    if (!rev || rev.status !== "pending") return null;
    this.decide(rev, decision.status, decision.decided_by, decision.decision_memo);
    await this.write(d);
    return rev;
  }

  async acceptRevision(id: string, decidedBy: RevisionParty, memo: string, contentHash: string | null) {
    const d = await this.read();
    const rev = (d.revisions ?? []).find((r) => r.id === id);
    if (!rev || rev.status !== "pending") throw new Error("수정 반영: revision is no longer pending");
    const doc = this.revisable(d, rev.document_id);
    if (doc.body !== rev.body_before) throw new Error(`수정 반영: revision of ${doc.number} is based on an outdated body`);
    this.decide(rev, "accepted", decidedBy, memo);
    const now = new Date().toISOString();
    doc.body = rev.body_after;
    doc.body_revision = (doc.body_revision ?? 0) + 1;
    doc.updated_at = now;
    if (contentHash) {
      const seal = d.signatures
        .filter((s) => s.document_id === doc.id && s.role === "provider")
        .sort((a, b) => a.signed_at.localeCompare(b.signed_at))
        .at(-1);
      if (seal) {
        d.signatures.push({
          ...seal,
          id: randomUUID(),
          created_at: now,
          signed_at: now,
          ip: null,
          user_agent: `admin:revision:${doc.body_revision}`,
          content_hash: contentHash,
        });
      }
    }
    await this.write(d);
    return doc.body_revision;
  }
}

// ---------------------------------------------------------------------------

/** Public (/d/[token]) access: service role, after the caller validated the token. */
export function publicRepo(): DocRepo | null {
  if (isCrmFixture()) return new FixtureRepo();
  const service = createServiceClient();
  return service ? new SupabaseRepo(service, service) : null;
}

/** Admin access: RLS-scoped session client for rows, service client only for Storage. */
export function adminRepo(session: Client | null): DocRepo {
  if (isCrmFixture()) return new FixtureRepo();
  if (!session) throw new Error("관리자 세션이 없어요.");
  return new SupabaseRepo(session, createServiceClient());
}

/** No 0/O/1/I/L: the number gets read aloud and typed by hand. */
const NUMBER_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** PQ26-7K3X-9M2A (견적) / PC26-… (계약): P + kind + 2-digit year + 8 random chars with letters AND digits. */
export function randomDocumentNumber(kind: "quote" | "contract", issueDate: string) {
  for (;;) {
    const body = Array.from(randomBytes(8), (b) => NUMBER_ALPHABET[b % NUMBER_ALPHABET.length]).join("");
    if (/[0-9]/.test(body) && /[A-Z]/.test(body)) {
      return `P${kind === "quote" ? "Q" : "C"}${issueDate.slice(2, 4)}-${body.slice(0, 4)}-${body.slice(4)}`;
    }
  }
}
