import "server-only";
import type { ProjectCredentialRow } from "@/lib/supabase/types";
import { parseVaultKey } from "./vault-crypto";

/** "ok" | "missing" (PROJECT_VAULT_KEY not set) | "invalid" (not base64 of 32 bytes). */
export type VaultState = "ok" | "missing" | "invalid";

export function vaultKey() {
  return parseVaultKey(process.env.PROJECT_VAULT_KEY);
}

export function vaultState(): VaultState {
  const key = vaultKey();
  return key.ok ? "ok" : key.reason;
}

/** Columns a list may read. The secret_* columns never leave the server. */
export const CREDENTIAL_LIST_COLUMNS = [
  "id",
  "created_at",
  "updated_at",
  "project_id",
  "service",
  "label",
  "login_id",
  "url",
  "notes",
  "owner",
  "key_version",
] as const satisfies readonly (keyof ProjectCredentialRow)[];

export type CredentialView = Pick<ProjectCredentialRow, (typeof CREDENTIAL_LIST_COLUMNS)[number]> & {
  has_secret: boolean;
};

export function credentialView(row: Pick<ProjectCredentialRow, (typeof CREDENTIAL_LIST_COLUMNS)[number]>): CredentialView {
  const view = Object.fromEntries(CREDENTIAL_LIST_COLUMNS.map((c) => [c, row[c]])) as unknown as CredentialView;
  view.has_secret = row.key_version != null;
  return view;
}
