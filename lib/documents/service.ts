import "server-only";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { serviceRoleKey } from "@/lib/supabase/env";
import type {
  DocumentItem,
  DocumentProvider,
  DocumentRow,
  DocumentSettingsRow,
  DocumentSignatureRow,
  Json,
} from "@/lib/supabase/types";
import { SITE_URL } from "@/lib/site";
import type { PaperSignature } from "@/components/documents/paper";
import { DEFAULT_PROVIDER, documentNumber, formatWon, kindLabels, statusLabel, type ProviderFileKind } from "./format";
import { effectiveTotals, isMultiOption, listTotalLabel, optionsOf } from "./options";
import type { DocRepo } from "./repo";

// ---------------------------------------------------------------------------
// Content hash (frozen at signing)
// ---------------------------------------------------------------------------

const item = (i: DocumentItem) => ({
  name: i.name,
  description: i.description,
  qty: Number(i.qty),
  unit: i.unit,
  unit_price: Number(i.unit_price),
  amount: Number(i.amount),
});

/**
 * Every field that is printed on the document, in a fixed shape.
 * 0006 fields are only added when used (stable() drops undefined), so a document without
 * annexes / options hashes exactly as it did before 0006.
 */
export function canonicalContent(doc: DocumentRow, provider: DocumentProvider) {
  const annexes = Array.isArray(doc.annexes) && doc.annexes.length ? doc.annexes : null;
  const options = isMultiOption(doc) ? optionsOf(doc) : null;
  return {
    kind: doc.kind,
    number: doc.number,
    version: doc.version,
    title: doc.title,
    recipient: {
      company: doc.recipient_company,
      name: doc.recipient_name,
      email: doc.recipient_email,
      phone: doc.recipient_phone,
      address: doc.recipient_address,
    },
    issue_date: doc.issue_date,
    valid_until: doc.valid_until,
    term_start: doc.term_start,
    term_end: doc.term_end,
    items: doc.items.map(item),
    subtotal: Number(doc.subtotal),
    vat: Number(doc.vat),
    total: Number(doc.total),
    currency: doc.currency,
    notes: doc.notes,
    payment_terms: doc.payment_terms,
    body: doc.body,
    options: doc.options,
    annexes: annexes
      ? annexes.map((a) => ({
          id: a.id,
          title: a.title,
          kind: a.kind,
          body: a.body,
          quote: a.quote
            ? {
                ...a.quote,
                items: a.quote.items.map(item),
                subtotal: Number(a.quote.subtotal),
                vat: Number(a.quote.vat),
                total: Number(a.quote.total),
              }
            : null,
        }))
      : undefined,
    quote_options: options
      ? options.map((o) => ({
          id: o.id,
          name: o.name,
          summary: o.summary,
          items: o.items.map(item),
          subtotal: Number(o.subtotal),
          vat: Number(o.vat),
          total: Number(o.total),
          payment_terms: o.payment_terms,
          duration: o.duration || undefined,
        }))
      : undefined,
    selected_option: doc.selected_option
      ? {
          id: doc.selected_option.id,
          name: doc.selected_option.name,
          subtotal: Number(doc.selected_option.subtotal),
          vat: Number(doc.selected_option.vat),
          total: Number(doc.selected_option.total),
        }
      : undefined,
    provider: {
      company_name: provider.company_name,
      representative: provider.representative,
      email: provider.email,
      phone: provider.phone,
      address: provider.address,
      business_number: provider.business_number,
      // 0011 입금 계좌: only when printed, so documents without one hash exactly as before.
      bank_name: provider.bank_name || undefined,
      bank_account: provider.bank_account || undefined,
      bank_holder: provider.bank_holder || undefined,
      // 0013 업태·종목: same rule (absent → old documents hash as before).
      business_type: provider.business_type || undefined,
      business_item: provider.business_item || undefined,
    },
  };
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(",")}}`;
  }
  return JSON.stringify(value ?? null);
}

export function contentHash(doc: DocumentRow, provider: DocumentProvider) {
  return createHash("sha256").update(stable(canonicalContent(doc, provider)), "utf8").digest("hex");
}

export function providerOf(doc: DocumentRow, settings: DocumentSettingsRow): DocumentProvider {
  if (doc.provider) return doc.provider;
  return providerFromSettings(settings);
}

export function providerFromSettings(settings: DocumentSettingsRow): DocumentProvider {
  return {
    company_name: settings.company_name || DEFAULT_PROVIDER.company_name,
    representative: settings.representative || DEFAULT_PROVIDER.representative,
    email: settings.email || DEFAULT_PROVIDER.email,
    phone: settings.phone || DEFAULT_PROVIDER.phone,
    address: settings.address,
    business_number: settings.business_number,
    // 0011: frozen into documents.provider at send. Empty strings stay out of the snapshot.
    ...(settings.bank_name ? { bank_name: settings.bank_name } : {}),
    ...(settings.bank_account ? { bank_account: settings.bank_account } : {}),
    ...(settings.bank_holder ? { bank_holder: settings.bank_holder } : {}),
    // 0013 업태·종목: frozen at send like the rest; empty stays out.
    ...(settings.business_type ? { business_type: settings.business_type } : {}),
    ...(settings.business_item ? { business_item: settings.business_item } : {}),
  };
}

// ---------------------------------------------------------------------------
// 사업자등록증·통장 사본 (0011): PDF / PNG / JPEG ≤ 4MB, checked by magic bytes.
// 4MB, not 5: Vercel functions reject request bodies over 4.5MB (multipart overhead included).
// ---------------------------------------------------------------------------

export const PROVIDER_FILE_MAX_BYTES = 4 * 1024 * 1024;

export const PROVIDER_FILE_TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
} as const;
export type ProviderFileExt = keyof typeof PROVIDER_FILE_TYPES;

/** File type from the first bytes (never from the name or the browser's mime). */
export function sniffProviderFile(bytes: Buffer): ProviderFileExt | null {
  if (bytes.length >= 5 && bytes.toString("latin1", 0, 5) === "%PDF-") return "pdf";
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(PNG_MAGIC) && bytes.toString("ascii", 12, 16) === "IHDR") return "png";
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  return null;
}

/** provider/business-cert-<ts>.pdf → "pdf" (the 0011 path check allows only these three). */
export function providerFileExt(filePath: string): ProviderFileExt | null {
  const m = filePath.match(/\.(pdf|png|jpg)$/);
  return m ? (m[1] as ProviderFileExt) : null;
}

const PROVIDER_FILE_NAMES: Record<ProviderFileKind, { ko: string; ascii: string }> = {
  "business-cert": { ko: "플럭_사업자등록증", ascii: "pluck-business-registration" },
  bankbook: { ko: "플럭_통장사본", ascii: "pluck-bankbook" },
};

/**
 * The stored file as a download: right content-type from the path, Korean file name via
 * RFC 5987 filename* (ASCII fallback for old clients), never cached or indexed.
 */
export function providerFileResponse(bytes: Buffer, kind: ProviderFileKind, ext: ProviderFileExt) {
  const name = PROVIDER_FILE_NAMES[kind];
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": PROVIDER_FILE_TYPES[ext],
      "content-length": String(bytes.length),
      "content-disposition": `attachment; filename="${name.ascii}.${ext}"; filename*=UTF-8''${encodeURIComponent(`${name.ko}.${ext}`)}`,
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
      "x-content-type-options": "nosniff",
    },
  });
}

// ---------------------------------------------------------------------------
// Signature PNG validation
// ---------------------------------------------------------------------------

export const SIGNATURE_MAX_BYTES = 300 * 1024;
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** data:image/png;base64,... → bytes, or an error message. PNG only, < 300KB, sane size. */
export function decodeSignaturePng(
  dataUrl: unknown,
  maxBytes = SIGNATURE_MAX_BYTES,
): { ok: true; bytes: Buffer } | { ok: false; error: string } {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:image/png;base64,")) {
    return { ok: false, error: "서명 이미지는 PNG 여야 해요." };
  }
  const b64 = dataUrl.slice("data:image/png;base64,".length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return { ok: false, error: "서명 이미지를 읽지 못했어요." };
  if (b64.length > Math.ceil((maxBytes * 4) / 3) + 4) {
    return { ok: false, error: `서명 이미지는 ${Math.round(maxBytes / 1024)}KB 이하여야 해요.` };
  }
  const bytes = Buffer.from(b64, "base64");
  if (bytes.length > maxBytes) {
    return { ok: false, error: `서명 이미지는 ${Math.round(maxBytes / 1024)}KB 이하여야 해요.` };
  }
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(PNG_MAGIC) || bytes.toString("ascii", 12, 16) !== "IHDR") {
    return { ok: false, error: "서명 이미지는 PNG 여야 해요." };
  }
  const width = bytes.readUInt32BE(16);
  const height = bytes.readUInt32BE(20);
  if (width < 50 || height < 20 || width > 3000 || height > 3000) {
    return { ok: false, error: "서명 이미지 크기가 올바르지 않아요." };
  }
  return { ok: true, bytes };
}

export function pngDataUrl(bytes: Buffer | null) {
  return bytes ? `data:image/png;base64,${bytes.toString("base64")}` : null;
}

/**
 * One signature per role for the printed page: the latest row. Since 0007 a contract gets
 * a fresh provider row (same seal image) for each applied 문구 수정, so the seal shown is
 * the one recorded for the agreed wording; older rows stay in the audit trail.
 */
export function latestPerRole<T extends Pick<DocumentSignatureRow, "role" | "signed_at">>(rows: T[]): T[] {
  const latest = new Map<string, T>();
  for (const row of rows) {
    const prev = latest.get(row.role);
    if (!prev || prev.signed_at <= row.signed_at) latest.set(row.role, row);
  }
  return rows.filter((row) => latest.get(row.role) === row);
}

export async function paperSignatures(repo: DocRepo, rows: DocumentSignatureRow[]): Promise<PaperSignature[]> {
  return Promise.all(
    latestPerRole(rows).map(async (s) => ({
      role: s.role,
      signer_name: s.signer_name,
      signer_title: s.signer_title,
      signed_at: s.signed_at,
      image: pngDataUrl(await repo.getFile(s.image_path)),
    })),
  );
}

// ---------------------------------------------------------------------------
// Render ticket: lets the server PDF renderer (headless Chromium, no cookies) open a
// document page in print mode, including drafts. 2-minute HMAC over the token.
// ---------------------------------------------------------------------------

function ticketSecret() {
  const explicit = process.env.DOCUMENT_RENDER_SECRET?.trim();
  if (explicit) return explicit;
  const key = serviceRoleKey();
  if (key) return createHash("sha256").update(`pluck-document-render:${key}`).digest("hex");
  if (process.env.NODE_ENV === "development") return "pluck-document-render-dev";
  return null;
}

export function createRenderTicket(token: string, ttlSeconds = 120) {
  const secret = ticketSecret();
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const sig = createHmac("sha256", secret).update(`${token}.${exp}`).digest("base64url");
  return `${exp}.${sig}`;
}

export function verifyRenderTicket(token: string, ticket: string | null | undefined) {
  if (!ticket) return false;
  const secret = ticketSecret();
  const [expRaw, sig] = ticket.split(".");
  const exp = Number(expRaw);
  if (!secret || !sig || !Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const expected = createHmac("sha256", secret).update(`${token}.${exp}`).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// ---------------------------------------------------------------------------
// 열람 비밀번호 gate: after the right code (documentPasscode = 보낸 날짜 YYYYMMDD) the
// visitor gets an httpOnly cookie scoped to /d/<token>: "<exp>.<HMAC(token, code, exp)>"
// with the render secret. The PDF renderer never needs it (it carries a render ticket).
// ---------------------------------------------------------------------------

export const GATE_COOKIE = "pluck_doc_gate";
export const GATE_DAYS = 30;

function gateSig(secret: string, token: string, code: string, exp: number) {
  return createHmac("sha256", secret).update(`gate:${token}:${code}:${exp}`).digest("base64url");
}

export function createGateCookie(token: string, code: string) {
  const secret = ticketSecret();
  if (!secret) return null;
  const exp = Math.floor(Date.now() / 1000) + GATE_DAYS * 86400;
  return `${exp}.${gateSig(secret, token, code, exp)}`;
}

export function verifyGateCookie(token: string, code: string, value: string | null | undefined) {
  if (!value) return false;
  const secret = ticketSecret();
  const [expRaw, sig] = value.split(".");
  const exp = Number(expRaw);
  if (!secret || !sig || !Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const a = Buffer.from(sig);
  const b = Buffer.from(gateSig(secret, token, code, exp));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function gateCookieOptions(token: string) {
  return {
    httpOnly: true,
    // Browsers accept Secure cookies on http://localhost too, so this is safe in dev.
    secure: true,
    sameSite: "lax" as const,
    path: `/d/${token}`,
    maxAge: GATE_DAYS * 86400,
  };
}

export function passcodeMatches(input: string, expected: string) {
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Wrong codes are logged as document_events kind 'sign_failed' + detail.reason 'passcode'
 * (0005's kind check is fixed; no new kind). Limit = 5 per document + IP per 10 minutes.
 */
export const GATE_LIMIT = { attempts: 5, minutes: 10 };
export const PASSCODE_REASON = "passcode";

export async function passcodeFailures(repo: DocRepo, documentId: string, ipHash: string) {
  const since = new Date(Date.now() - GATE_LIMIT.minutes * 60_000).toISOString();
  return repo.countEvents(ipHash, ["sign_failed"], since, { documentId, reason: PASSCODE_REASON });
}

// ---------------------------------------------------------------------------
// Visitors: IP hash (same salt as the inquiry form), rate limits
// ---------------------------------------------------------------------------

export function clientIp(h: Headers) {
  const forwarded = h.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return h.get("x-real-ip")?.trim() || null;
}

export function hashIp(ip: string | null) {
  if (!ip) return null;
  const salt = process.env.IP_HASH_SALT || "pluck-inquiry";
  return createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

export const RATE_LIMITS = {
  view: { kinds: ["view"] as const, perHour: 120 },
  sign: { kinds: ["sign", "sign_failed"] as const, perHour: 10 },
  pdf: { kinds: ["pdf"] as const, perHour: 30 },
  /** 0007 문구 수정: proposals and decisions from the public page. */
  revision: { kinds: ["revision"] as const, perHour: 30 },
};

export async function isRateLimited(repo: DocRepo, ipHash: string | null, limit: keyof typeof RATE_LIMITS) {
  if (!ipHash) return false;
  const rule = RATE_LIMITS[limit];
  const since = new Date(Date.now() - 3600_000).toISOString();
  let count = await repo.countEvents(ipHash, [...rule.kinds], since);
  // Wrong 열람 비밀번호 attempts share the sign_failed kind but have their own limit.
  if (limit === "sign" && count > 0) {
    count -= await repo.countEvents(ipHash, ["sign_failed"], since, { reason: PASSCODE_REASON });
  }
  return count >= rule.perHour;
}

// ---------------------------------------------------------------------------
// Discord (same webhook as new inquiries)
// ---------------------------------------------------------------------------

export async function notifyDocument(doc: DocumentRow, event: "viewed" | "signed", extra?: string) {
  const webhook = process.env.DISCORD_WEBHOOK_URL?.trim();
  if (!webhook) return;
  const kind = kindLabels[doc.kind];
  const who = doc.recipient_company || doc.recipient_name || "고객";
  const title =
    event === "viewed"
      ? `${kind} 열람 · ${who}`
      : `${kind} ${doc.kind === "quote" ? "승인" : "서명"} 완료 · ${who}`;
  try {
    await fetch(webhook, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        allowed_mentions: { parse: [] },
        embeds: [
          {
            title: title.slice(0, 250),
            url: `${SITE_URL}/admin/documents/${doc.id}`,
            color: event === "signed" ? 0x2f9e6b : 0x335aeb,
            fields: [
              { name: "문서", value: documentNumber(doc.number, doc.version), inline: true },
              { name: "상태", value: statusLabel(doc.kind, event === "signed" ? "signed" : "viewed"), inline: true },
              {
                name: "합계",
                value: doc.selected_option ? formatWon(effectiveTotals(doc).total) : listTotalLabel(doc),
                inline: true,
              },
              ...(doc.selected_option
                ? [{ name: "선택안", value: `${doc.selected_option.name} 승인`.slice(0, 200), inline: false }]
                : isMultiOption(doc)
                  ? [{ name: "안", value: optionsOf(doc).map((o) => `${o.name} ${formatWon(o.total)}`).join("\n").slice(0, 900), inline: false }]
                  : []),
              { name: "건명", value: (doc.title || "-").slice(0, 200), inline: false },
              ...(extra ? [{ name: "서명자", value: extra.slice(0, 200), inline: false }] : []),
            ],
            timestamp: new Date().toISOString(),
          },
        ],
      }),
    });
  } catch (error) {
    console.error("[documents] discord webhook failed", error);
  }
}

// ---------------------------------------------------------------------------
// Provider signature applied on send
// ---------------------------------------------------------------------------

export async function applyProviderSignature(
  repo: DocRepo,
  doc: DocumentRow,
  settings: DocumentSettingsRow,
  provider: DocumentProvider,
) {
  if (!settings.signature_path) return false;
  const existing = await repo.signatures(doc.id);
  if (existing.some((s) => s.role === "provider")) return true;
  const bytes = await repo.getFile(settings.signature_path);
  if (!bytes) return false;
  // Copy so a later seal change never alters an already-sent document.
  const filePath = `signatures/${doc.id}/provider-${randomUUID()}.png`;
  await repo.putFile(filePath, bytes);
  await repo.addSignature({
    document_id: doc.id,
    role: "provider",
    signer_name: provider.representative,
    signer_title: `${provider.company_name} 대표`,
    image_path: filePath,
    signed_at: new Date().toISOString(),
    ip: null,
    user_agent: "admin",
    content_hash: contentHash(doc, provider),
  });
  return true;
}

export function snapshotJson(doc: DocumentRow, provider: DocumentProvider) {
  return canonicalContent(doc, provider) as unknown as Json;
}

export function publicUrl(token: string) {
  return `${SITE_URL}/d/${token}`;
}
