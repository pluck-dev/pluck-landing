"use server";

import { randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { documentPasscode, isExpired } from "@/lib/documents/format";
import { isMultiOption, optionsOf, selectedOf } from "@/lib/documents/options";
import { publicRepo } from "@/lib/documents/repo";
import type { SelectedOption } from "@/lib/supabase/types";
import {
  clientIp,
  contentHash,
  createGateCookie,
  decodeSignaturePng,
  GATE_COOKIE,
  GATE_LIMIT,
  gateCookieOptions,
  hashIp,
  passcodeFailures,
  passcodeMatches,
  PASSCODE_REASON,
  verifyGateCookie,
  isRateLimited,
  notifyDocument,
  providerOf,
  snapshotJson,
} from "@/lib/documents/service";

const TOKEN = /^[A-Za-z0-9_-]{22,64}$/;

const input = z.object({
  expectedHash: z.string().regex(/^[0-9a-f]{64}$/),
  name: z.string().trim().min(1, "이름을 입력해 주세요.").max(60, "이름은 60자까지 쓸 수 있어요."),
  title: z.string().trim().max(120, "회사/직함은 120자까지 쓸 수 있어요."),
  agree: z.literal(true, { error: "전자서명 동의에 체크해 주세요." }),
  signature: z.string().max(450_000, "서명 이미지는 300KB 이하여야 해요."),
  /** 안별 견적: the option the client approves ("B안으로 승인"). Required when 2+ options. */
  optionId: z.string().max(64).nullable().optional(),
});

export type SignResult = { ok: true } | { ok: false; error: string };

/**
 * Public sign / approve. Order matters:
 * rate limit → token → state (sent/viewed, not expired) → the content the signer saw is
 * still the current content (hash) → PNG checks → store image → audit row → freeze.
 */
export async function signDocument(token: string, raw: unknown): Promise<SignResult> {
  if (typeof token !== "string" || !TOKEN.test(token)) return { ok: false, error: "문서를 찾을 수 없어요." };
  const repo = publicRepo();
  if (!repo) return { ok: false, error: "지금은 서명할 수 없어요. 잠시 후 다시 시도해 주세요." };

  const h = await headers();
  const ip = clientIp(h);
  const ipHash = hashIp(ip);
  const userAgent = h.get("user-agent")?.slice(0, 500) ?? null;

  if (await isRateLimited(repo, ipHash, "sign")) {
    return { ok: false, error: "시도가 너무 많아요. 한 시간 뒤에 다시 시도해 주세요." };
  }

  const doc = await repo.byToken(token).catch(() => null);
  if (!doc || doc.status === "draft") return { ok: false, error: "문서를 찾을 수 없어요." };
  const gate = (await cookies()).get(GATE_COOKIE)?.value;
  if (!verifyGateCookie(token, documentPasscode(doc), gate)) {
    return { ok: false, error: "열람 비밀번호를 먼저 입력해 주세요. 새로고침해 주세요." };
  }

  const fail = async (error: string, reason: string) => {
    await repo.addEvent({ document_id: doc.id, kind: "sign_failed", ip_hash: ipHash, user_agent: userAgent, detail: { reason } });
    return { ok: false as const, error };
  };

  if (doc.status === "signed") return fail("이미 서명이 끝난 문서예요.", "already_signed");
  if (doc.status === "void") return fail("무효 처리된 문서라 서명할 수 없어요.", "void");
  if (isExpired(doc.kind, doc.valid_until)) return fail("유효기간이 지난 견적서예요.", "expired");

  const parsed = input.safeParse(raw);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "입력값을 확인해 주세요.", "invalid_input");
  const data = parsed.data;

  const settings = await repo.settings();
  const provider = providerOf(doc, settings);
  const hash = contentHash(doc, provider);
  if (hash !== data.expectedHash) {
    return fail("문서 내용이 바뀌었어요. 새로고침해서 최신 내용을 확인한 뒤 다시 서명해 주세요.", "hash_mismatch");
  }

  // 안별 견적: the chosen option becomes part of the signed content (snapshot + hash).
  let selected: SelectedOption | null = null;
  if (isMultiOption(doc)) {
    const option = optionsOf(doc).find((o) => o.id === data.optionId);
    if (!option) return fail("승인할 안을 골라 주세요.", "no_option");
    selected = selectedOf(option);
  }
  const signedDoc = selected ? { ...doc, selected_option: selected } : doc;
  const finalHash = selected ? contentHash(signedDoc, provider) : hash;

  const png = decodeSignaturePng(data.signature);
  if (!png.ok) return fail(png.error, "bad_image");

  const signedAt = new Date().toISOString();
  const imagePath = `signatures/${doc.id}/client-${randomUUID()}.png`;
  try {
    await repo.putFile(imagePath, png.bytes);
    await repo.addSignature({
      document_id: doc.id,
      role: "client",
      signer_name: data.name,
      signer_title: data.title,
      image_path: imagePath,
      signed_at: signedAt,
      ip,
      user_agent: userAgent,
      content_hash: finalHash,
    });
  } catch (error) {
    console.error("[documents] sign failed", error);
    return fail("서명을 저장하지 못했어요. 이미 서명된 문서인지 확인해 주세요.", "store_failed");
  }

  const updated = await repo
    .update(
      doc.id,
      {
        status: "signed",
        signed_at: signedAt,
        content_hash: finalHash,
        ...(selected ? { selected_option: selected } : {}),
        // The provider block was frozen into documents.provider on send; the snapshot keeps it too.
        signed_snapshot: snapshotJson(signedDoc, provider),
      },
      ["sent", "viewed"],
    )
    .catch((error) => {
      console.error("[documents] freeze failed", error);
      return null;
    });
  if (!updated) return fail("서명 상태를 저장하지 못했어요. 새로고침 후 확인해 주세요.", "freeze_failed");

  await repo.addEvent({
    document_id: doc.id,
    kind: "sign",
    ip_hash: ipHash,
    user_agent: userAgent,
    detail: { signer: data.name, hash: finalHash, ...(selected ? { option: selected.name } : {}) },
  });
  after(() => notifyDocument(updated, "signed", data.title ? `${data.title} ${data.name}` : data.name));
  return { ok: true };
}

export type UnlockState = { error: string | null };

const WRONG_CODE = "비밀번호가 맞지 않아요. 문서를 받은 날짜 8자리를 입력해 주세요.";
const TOO_MANY = "시도가 너무 많아요. 잠시 후 다시 시도해 주세요.";

/**
 * 열람 비밀번호 gate (bound to the token in gate.tsx). Right code → httpOnly cookie scoped
 * to /d/<token> for 30 days, then back to the page. Wrong codes are logged per document +
 * IP; 5 in 10 minutes locks that pair out until the window passes.
 */
export async function unlockDocument(token: string, _prev: UnlockState, form: FormData): Promise<UnlockState> {
  if (typeof token !== "string" || !TOKEN.test(token)) return { error: "문서를 찾을 수 없어요." };
  const repo = publicRepo();
  if (!repo) return { error: "지금은 문서를 열 수 없어요. 잠시 후 다시 시도해 주세요." };
  const doc = await repo.byToken(token).catch(() => null);
  if (!doc || doc.status === "draft") return { error: "문서를 찾을 수 없어요." };

  const h = await headers();
  // No IP header (rare): still limit per document.
  const ipHash = hashIp(clientIp(h) ?? "unknown")!;
  if ((await passcodeFailures(repo, doc.id, ipHash)) >= GATE_LIMIT.attempts) return { error: TOO_MANY };

  const code = String(form.get("code") ?? "").replace(/\D/g, "").slice(0, 8);
  if (!passcodeMatches(code, documentPasscode(doc))) {
    await repo.addEvent({
      document_id: doc.id,
      kind: "sign_failed",
      ip_hash: ipHash,
      user_agent: h.get("user-agent")?.slice(0, 500) ?? null,
      detail: { reason: PASSCODE_REASON },
    });
    return { error: WRONG_CODE };
  }

  const value = createGateCookie(token, documentPasscode(doc));
  if (!value) return { error: "지금은 문서를 열 수 없어요. 잠시 후 다시 시도해 주세요." };
  (await cookies()).set(GATE_COOKIE, value, gateCookieOptions(token));
  redirect(`/d/${token}`);
}
