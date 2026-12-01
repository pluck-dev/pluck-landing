// node --test test/  (Node 22.18+/24 strips the .ts types on import)
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import {
  credentialAad,
  openSecret,
  parseVaultKey,
  sealSecret,
  VAULT_KEY_VERSION,
} from "../lib/projects/vault-crypto.ts";
import { ddayLabel, periodEnd, warrantyUntil } from "../lib/projects/dates.ts";

const keyB64 = randomBytes(32).toString("base64");
const key = parseVaultKey(keyB64);
const aad = credentialAad("11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222");

test("vault key parsing", () => {
  assert.equal(key.ok, true);
  assert.deepEqual(parseVaultKey(undefined), { ok: false, reason: "missing" });
  assert.deepEqual(parseVaultKey("   "), { ok: false, reason: "missing" });
  assert.deepEqual(parseVaultKey("short"), { ok: false, reason: "invalid" });
  assert.deepEqual(parseVaultKey(randomBytes(16).toString("base64")), { ok: false, reason: "invalid" });
  assert.deepEqual(parseVaultKey(randomBytes(48).toString("base64")), { ok: false, reason: "invalid" });
  // URL-safe base64 of 32 bytes works too.
  assert.equal(parseVaultKey(randomBytes(32).toString("base64url")).ok, true);
});

test("round trip (unicode, multi-line, long)", () => {
  for (const plain of ["hunter2", "비밀번호!@#한글 🔑", "line1\nrecovery codes\n  x9y8", "a".repeat(4000)]) {
    const sealed = sealSecret(plain, key.key, aad);
    assert.equal(sealed.key_version, VAULT_KEY_VERSION);
    assert.match(sealed.secret_iv, /^[A-Za-z0-9+/]{16}$/); // matches the 0010 check
    assert.match(sealed.secret_tag, /^[A-Za-z0-9+/]{22}==$/);
    assert.match(sealed.secret_ciphertext, /^[A-Za-z0-9+/]+={0,2}$/);
    assert.ok(!sealed.secret_ciphertext.includes(Buffer.from(plain).toString("base64").slice(0, 8)));
    assert.equal(openSecret(sealed, key.key, aad), plain);
  }
});

test("fresh iv every time", () => {
  const a = sealSecret("same", key.key, aad);
  const b = sealSecret("same", key.key, aad);
  assert.notEqual(a.secret_iv, b.secret_iv);
  assert.notEqual(a.secret_ciphertext, b.secret_ciphertext);
});

test("tamper detection", () => {
  const sealed = sealSecret("top secret", key.key, aad);
  const flip = (b64) => {
    const buf = Buffer.from(b64, "base64");
    buf[0] ^= 1;
    return buf.toString("base64");
  };
  assert.throws(() => openSecret({ ...sealed, secret_ciphertext: flip(sealed.secret_ciphertext) }, key.key, aad));
  assert.throws(() => openSecret({ ...sealed, secret_tag: flip(sealed.secret_tag) }, key.key, aad));
  assert.throws(() => openSecret({ ...sealed, secret_iv: flip(sealed.secret_iv) }, key.key, aad));
  // Moved onto another credential row → AAD mismatch.
  assert.throws(() => openSecret(sealed, key.key, credentialAad("11111111-1111-4111-8111-111111111111", "33333333-3333-4333-8333-333333333333")));
  // Wrong key.
  assert.throws(() => openSecret(sealed, randomBytes(32), aad));
  // Unknown key version / malformed parts.
  assert.throws(() => openSecret({ ...sealed, key_version: 2 }, key.key, aad), /key version/);
  assert.throws(() => openSecret({ ...sealed, secret_tag: "AAAA" }, key.key, aad), /malformed/);
});

test("periodEnd follows 민법 제160조", () => {
  assert.equal(periodEnd("2026-01-10", 3), "2026-04-09");
  assert.equal(periodEnd("2026-11-30", 3), "2027-02-28");
  assert.equal(periodEnd("2027-11-30", 3), "2028-02-29");
  assert.equal(periodEnd("2026-01-31", 1), "2026-02-28");
  assert.equal(periodEnd("2026-03-01", 12), "2027-02-28");
  assert.equal(periodEnd("2026-12-15", 1), "2027-01-14");
});

test("warrantyUntil prefers 검수 완료일", () => {
  assert.equal(warrantyUntil({ accepted_on: "2026-05-02", due_date: "2026-04-30" }, 3), "2026-08-01");
  assert.equal(warrantyUntil({ accepted_on: null, due_date: "2026-04-30" }, 3), "2026-07-29");
  assert.equal(warrantyUntil({ accepted_on: null, due_date: null }, 3), null);
  assert.equal(warrantyUntil({ due_date: "2026-04-30" }, 0), null);
});

test("ddayLabel", () => {
  assert.equal(ddayLabel("2026-12-01", "2026-12-01"), "D-day");
  assert.equal(ddayLabel("2026-12-13", "2026-12-01"), "D-12");
  assert.equal(ddayLabel("2026-11-28", "2026-12-01"), "D+3");
});
