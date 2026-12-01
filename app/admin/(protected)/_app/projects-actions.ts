"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getAdmin } from "@/lib/crm/auth";
import { todayKst } from "@/lib/documents/format";
import { adminRepo } from "@/lib/documents/repo";
import { syncProjectFromContract, type SyncResult } from "@/lib/projects/contract";
import { adminProjectStore } from "@/lib/projects/store";
import { CREDENTIAL_LIST_COLUMNS, credentialView, vaultKey, vaultState, type CredentialView, type VaultState } from "@/lib/projects/vault";
import { credentialAad, openSecret, sealSecret, SECRET_MAX_LENGTH } from "@/lib/projects/vault-crypto";
import {
  CREDENTIAL_SERVICES,
  LINK_KINDS,
  NOTE_KINDS,
  RENEWAL_KINDS,
  type CredentialEventAction,
  type Json,
  type ProjectCredentialEventRow,
  type ProjectLinkRow,
  type ProjectNoteRow,
  type ProjectRenewalRow,
} from "@/lib/supabase/types";

/**
 * Project hub (0010): links, renewals, work log, credential vault, contract → project.
 * Server Functions like the documents module — the vault must decrypt on the server and
 * the same code has to run against the dev fixture store. Every call re-checks the admin;
 * rows go through the RLS-scoped session client.
 *
 * Vault rules: list calls never select the secret_* columns; a secret is decrypted only
 * in revealCredential, after the admin check, and every create/update/delete/reveal/copy
 * appends a project_credential_events row (never the value). Nothing here logs a secret.
 */

type Fail = { ok: false; error: string };

async function context() {
  const admin = await getAdmin();
  if (!admin) throw new Error("관리자 권한이 없어요. 다시 로그인해 주세요.");
  return { admin, store: adminProjectStore(admin.supabase) };
}

function failure(error: unknown): Fail {
  if (error instanceof z.ZodError) return { ok: false, error: error.issues[0]?.message ?? "입력값을 확인해 주세요." };
  return { ok: false, error: error instanceof Error ? error.message : "처리하지 못했어요." };
}

const id = z.string().regex(/^[0-9a-f-]{36}$/i, "잘못된 주소예요.");
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `${max}자까지 쓸 수 있어요.`)
    .nullish()
    .transform((v) => v || null);
const httpUrl = z
  .string()
  .trim()
  .max(2000)
  .refine((v) => /^https?:\/\/\S+$/.test(v), "http(s):// 로 시작하는 주소를 입력해 주세요.");
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "날짜를 입력해 주세요.");

// ---------------------------------------------------------------------------
// Load
// ---------------------------------------------------------------------------

export type ProjectHub = {
  links: ProjectLinkRow[];
  renewals: ProjectRenewalRow[];
  notes: ProjectNoteRow[];
  credentials: CredentialView[];
  events: ProjectCredentialEventRow[];
  vault: VaultState;
};

export async function loadProjectHub(projectId: string): Promise<({ ok: true } & ProjectHub) | Fail> {
  try {
    const { store } = await context();
    const project_id = id.parse(projectId);
    const [links, renewals, notes, credentials, events] = await Promise.all([
      store.select("project_links", { project_id }, { order: [{ column: "sort" }, { column: "created_at" }] }),
      store.select("project_renewals", { project_id }, { order: [{ column: "expires_on" }] }),
      store.select(
        "project_notes",
        { project_id },
        { order: [{ column: "happened_on", ascending: false }, { column: "created_at", ascending: false }], limit: 300 },
      ),
      store.select("project_credentials", { project_id }, { columns: CREDENTIAL_LIST_COLUMNS, order: [{ column: "created_at" }] }),
      store.select("project_credential_events", { project_id }, { order: [{ column: "created_at", ascending: false }], limit: 50 }),
    ]);
    return { ok: true, links, renewals, notes, credentials: credentials.map(credentialView), events, vault: vaultState() };
  } catch (error) {
    return failure(error);
  }
}

/** Every renewal (small table) for the projects list warnings. */
export async function loadRenewals(): Promise<{ ok: true; renewals: ProjectRenewalRow[] } | Fail> {
  try {
    const { store } = await context();
    return { ok: true, renewals: await store.select("project_renewals", {}, { order: [{ column: "expires_on" }] }) };
  } catch (error) {
    return failure(error);
  }
}

// ---------------------------------------------------------------------------
// Links, renewals, work log
// ---------------------------------------------------------------------------

const linkInput = z.object({
  id: id.nullish(),
  project_id: id,
  kind: z.enum(LINK_KINDS),
  label: z.string().trim().min(1, "이름을 입력해 주세요.").max(80, "이름은 80자까지 쓸 수 있어요."),
  url: httpUrl,
});

export async function saveLink(raw: unknown): Promise<{ ok: true; link: ProjectLinkRow } | Fail> {
  try {
    const { store } = await context();
    const { id: linkId, ...row } = linkInput.parse(raw);
    if (linkId) {
      const [link] = await store.update("project_links", { id: linkId, project_id: row.project_id }, row);
      if (!link) throw new Error("링크를 찾지 못했어요.");
      return { ok: true, link };
    }
    const sort = (await store.select("project_links", { project_id: row.project_id }, { columns: ["sort"] })).reduce(
      (max, l) => Math.max(max, l.sort),
      -1,
    );
    return { ok: true, link: await store.insert("project_links", { ...row, sort: sort + 1 }) };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteLink(linkId: string): Promise<{ ok: true } | Fail> {
  try {
    const { store } = await context();
    await store.remove("project_links", { id: id.parse(linkId) });
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

const renewalInput = z.object({
  id: id.nullish(),
  project_id: id,
  kind: z.enum(RENEWAL_KINDS),
  label: z.string().trim().min(1, "이름을 입력해 주세요.").max(120, "이름은 120자까지 쓸 수 있어요."),
  expires_on: isoDate,
  auto_renew: z.boolean(),
  owner: z.enum(["client", "pluck"]),
  notes: optionalText(1000),
});

export async function saveRenewal(raw: unknown): Promise<{ ok: true; renewal: ProjectRenewalRow } | Fail> {
  try {
    const { store } = await context();
    const { id: renewalId, ...row } = renewalInput.parse(raw);
    if (renewalId) {
      const [renewal] = await store.update("project_renewals", { id: renewalId, project_id: row.project_id }, row);
      if (!renewal) throw new Error("갱신 일정을 찾지 못했어요.");
      return { ok: true, renewal };
    }
    return { ok: true, renewal: await store.insert("project_renewals", row) };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteRenewal(renewalId: string): Promise<{ ok: true } | Fail> {
  try {
    const { store } = await context();
    await store.remove("project_renewals", { id: id.parse(renewalId) });
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

const noteInput = z.object({
  project_id: id,
  kind: z.enum(NOTE_KINDS),
  happened_on: isoDate,
  body: z.string().trim().min(1, "내용을 입력해 주세요.").max(10000, "10,000자까지 쓸 수 있어요."),
});

export async function addNote(raw: unknown): Promise<{ ok: true; note: ProjectNoteRow } | Fail> {
  try {
    const { admin, store } = await context();
    return { ok: true, note: await store.insert("project_notes", { ...noteInput.parse(raw), author: admin.email }) };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteNote(noteId: string): Promise<{ ok: true } | Fail> {
  try {
    const { store } = await context();
    await store.remove("project_notes", { id: id.parse(noteId) });
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

// ---------------------------------------------------------------------------
// Credential vault
// ---------------------------------------------------------------------------

const VAULT_OFF: Record<Exclude<VaultState, "ok">, string> = {
  missing: "보관함 열쇠(PROJECT_VAULT_KEY)가 설정되지 않아 저장할 수 없어요.",
  invalid: "보관함 열쇠(PROJECT_VAULT_KEY)가 올바르지 않아요. base64 32바이트 값이어야 해요.",
};

function requireKey() {
  const key = vaultKey();
  if (!key.ok) throw new Error(VAULT_OFF[key.reason]);
  return key.key;
}

const credentialInput = z.object({
  id: id.nullish(),
  project_id: id,
  service: z.enum(CREDENTIAL_SERVICES),
  label: z.string().trim().min(1, "이름을 입력해 주세요.").max(120, "이름은 120자까지 쓸 수 있어요."),
  login_id: optionalText(320),
  url: z
    .string()
    .trim()
    .max(2000)
    .nullish()
    .transform((v) => v || null)
    .refine((v) => v === null || /^https?:\/\/\S+$/.test(v), "주소는 http(s):// 로 시작해야 해요."),
  notes: optionalText(2000),
  owner: z.enum(["client", "pluck"]),
  /** Empty on edit = keep the stored secret. Not trimmed (spaces can be part of a password). */
  secret: z.string().max(SECRET_MAX_LENGTH, `비밀번호는 ${SECRET_MAX_LENGTH}자까지 쓸 수 있어요.`).nullish(),
  clearSecret: z.boolean().optional(),
});

async function audit(
  store: Awaited<ReturnType<typeof context>>["store"],
  actor: string,
  action: CredentialEventAction,
  projectId: string,
  credentialId: string,
  detail: Json,
) {
  await store.insert("project_credential_events", {
    project_id: projectId,
    credential_id: credentialId,
    actor,
    action,
    detail,
  });
}

export async function saveCredential(raw: unknown): Promise<{ ok: true; credential: CredentialView } | Fail> {
  try {
    const { admin, store } = await context();
    // No key → no saving at all (never a plaintext fallback).
    const key = requireKey();
    const { id: existingId, secret, clearSecret, ...fields } = credentialInput.parse(raw);
    const credentialId = existingId ?? randomUUID();
    const sealed = secret ? sealSecret(secret, key, credentialAad(fields.project_id, credentialId)) : null;
    const cleared = { secret_ciphertext: null, secret_iv: null, secret_tag: null, key_version: null };

    if (existingId) {
      const [before] = await store.select("project_credentials", { id: existingId, project_id: fields.project_id }, { columns: CREDENTIAL_LIST_COLUMNS });
      if (!before) throw new Error("계정 정보를 찾지 못했어요.");
      const [row] = await store.update(
        "project_credentials",
        { id: existingId, project_id: fields.project_id },
        { ...fields, ...(sealed ?? (clearSecret ? cleared : {})) },
      );
      if (!row) throw new Error("계정 정보를 찾지 못했어요.");
      const changed = (["service", "label", "login_id", "url", "notes", "owner"] as const).filter((k) => before[k] !== fields[k]);
      await audit(store, admin.email, "update", fields.project_id, existingId, {
        label: fields.label,
        service: fields.service,
        changed,
        secret: sealed ? "replaced" : clearSecret ? "cleared" : "kept",
      });
      return { ok: true, credential: credentialView(row) };
    }

    const row = await store.insert("project_credentials", { id: credentialId, ...fields, ...(sealed ?? {}) });
    await audit(store, admin.email, "create", fields.project_id, credentialId, {
      label: fields.label,
      service: fields.service,
      secret: sealed ? "set" : "none",
    });
    return { ok: true, credential: credentialView(row) };
  } catch (error) {
    return failure(error);
  }
}

export async function deleteCredential(credentialId: string): Promise<{ ok: true } | Fail> {
  try {
    const { admin, store } = await context();
    const [row] = await store.select("project_credentials", { id: id.parse(credentialId) }, { columns: CREDENTIAL_LIST_COLUMNS });
    if (!row) throw new Error("계정 정보를 찾지 못했어요.");
    await store.remove("project_credentials", { id: row.id });
    await audit(store, admin.email, "delete", row.project_id, row.id, { label: row.label, service: row.service });
    return { ok: true };
  } catch (error) {
    return failure(error);
  }
}

/**
 * The only place a secret is decrypted. purpose "reveal" (보기, shown ~20s) or "copy" (복사).
 * The audit row is written before the value is returned; if it can't be written, nothing is.
 */
export async function revealCredential(credentialId: string, purpose: "reveal" | "copy"): Promise<{ ok: true; secret: string } | Fail> {
  try {
    const { admin, store } = await context();
    const action = purpose === "copy" ? "copy" : "reveal";
    const key = vaultKey();
    if (!key.ok) throw new Error(key.reason === "missing" ? "보관함 열쇠(PROJECT_VAULT_KEY)가 설정되지 않아 열 수 없어요." : VAULT_OFF.invalid);
    const [row] = await store.select("project_credentials", { id: id.parse(credentialId) });
    if (!row) throw new Error("계정 정보를 찾지 못했어요.");
    if (!row.secret_ciphertext || !row.secret_iv || !row.secret_tag || row.key_version == null) {
      throw new Error("저장된 비밀번호가 없어요.");
    }
    let secret: string;
    try {
      secret = openSecret(
        { secret_ciphertext: row.secret_ciphertext, secret_iv: row.secret_iv, secret_tag: row.secret_tag, key_version: row.key_version },
        key.key,
        credentialAad(row.project_id, row.id),
      );
    } catch {
      await audit(store, admin.email, action, row.project_id, row.id, { label: row.label, failed: true });
      throw new Error("열 수 없어요. 보관함 열쇠가 바뀌었거나 값이 손상됐어요.");
    }
    await audit(store, admin.email, action, row.project_id, row.id, { label: row.label, service: row.service });
    return { ok: true, secret };
  } catch (error) {
    return failure(error);
  }
}

// ---------------------------------------------------------------------------
// Contract → project (admin button on a signed contract)
// ---------------------------------------------------------------------------

export async function projectFromContract(documentId: string): Promise<({ ok: true } & SyncResult) | Fail> {
  try {
    const { admin, store } = await context();
    const docs = adminRepo(admin.supabase);
    const doc = await docs.get(id.parse(documentId));
    if (!doc) throw new Error("문서를 찾지 못했어요.");
    const result = await syncProjectFromContract(store, docs, doc, admin.email, todayKst());
    return { ok: true, ...result };
  } catch (error) {
    return failure(error);
  }
}
