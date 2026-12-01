import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * 계정 보관함 encryption (pure; no Next/server-only imports so the unit test can load it).
 *
 * AES-256-GCM, key = PROJECT_VAULT_KEY (base64 of 32 random bytes, server env only).
 * Each secret gets a fresh 12-byte IV; the 16-byte tag authenticates it. The AAD binds the
 * ciphertext to its credential row (project id + credential id), so a ciphertext copied
 * onto another row fails to open. The DB stores base64 ciphertext / iv / tag + key version.
 *
 * Key rotation (not built yet): add the new key under a new version, re-seal rows whose
 * key_version is older, then retire the old key. key_version is stored for that day.
 */

export const VAULT_KEY_VERSION = 1;
export const SECRET_MAX_LENGTH = 4000;

export type SealedSecret = {
  secret_ciphertext: string;
  secret_iv: string;
  secret_tag: string;
  key_version: number;
};

export type VaultKeyResult = { ok: true; key: Buffer } | { ok: false; reason: "missing" | "invalid" };

/** Accepts standard or URL-safe base64; must decode to exactly 32 bytes. */
export function parseVaultKey(raw: string | undefined | null): VaultKeyResult {
  const value = raw?.trim();
  if (!value) return { ok: false, reason: "missing" };
  if (!/^[A-Za-z0-9+/_-]{43}=?$/.test(value)) return { ok: false, reason: "invalid" };
  const key = Buffer.from(value.replace(/-/g, "+").replace(/_/g, "/"), "base64");
  return key.length === 32 ? { ok: true, key } : { ok: false, reason: "invalid" };
}

export function credentialAad(projectId: string, credentialId: string) {
  return `pluck-vault:v1:${projectId}:${credentialId}`;
}

export function sealSecret(plain: string, key: Buffer, aad: string): SealedSecret {
  if (key.length !== 32) throw new Error("vault key must be 32 bytes");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return {
    secret_ciphertext: ciphertext.toString("base64"),
    secret_iv: iv.toString("base64"),
    secret_tag: cipher.getAuthTag().toString("base64"),
    key_version: VAULT_KEY_VERSION,
  };
}

/** Throws when the key, AAD, iv, tag or ciphertext don't match (tampering or wrong key). */
export function openSecret(sealed: SealedSecret, key: Buffer, aad: string): string {
  if (sealed.key_version !== VAULT_KEY_VERSION) throw new Error(`unknown vault key version ${sealed.key_version}`);
  const iv = Buffer.from(sealed.secret_iv, "base64");
  const tag = Buffer.from(sealed.secret_tag, "base64");
  if (iv.length !== 12 || tag.length !== 16) throw new Error("malformed sealed secret");
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAAD(Buffer.from(aad, "utf8"));
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(Buffer.from(sealed.secret_ciphertext, "base64")), decipher.final()]).toString("utf8");
}
