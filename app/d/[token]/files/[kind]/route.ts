import { cookies } from "next/headers";
import { documentPasscode, PROVIDER_FILE_KINDS, type ProviderFileKind } from "@/lib/documents/format";
import { publicRepo } from "@/lib/documents/repo";
import {
  clientIp,
  GATE_COOKIE,
  hashIp,
  isRateLimited,
  providerFileExt,
  providerFileResponse,
  verifyGateCookie,
} from "@/lib/documents/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOKEN = /^[A-Za-z0-9_-]{22,64}$/;

/**
 * 플럭 사업자등록증 / 통장 사본 for the person holding the document link (0011).
 * Same rules as /pdf: real token, not a draft, 열람 비밀번호 gate cookie (else 303 to the gate).
 * Void documents still serve the files (the account / registration don't depend on the
 * document, and the void notice already tells the visitor not to sign).
 * Always the CURRENT settings file (not snapshotted at send): if the owner replaces the
 * bankbook, every open link serves the new one.
 * Logged as document_events kind 'view' + detail.file (no new kind → the 0007 kind check is
 * untouched) and rate-limited with the views. No Discord ping.
 */
export async function GET(request: Request, ctx: { params: Promise<{ token: string; kind: string }> }) {
  const { token, kind } = await ctx.params;
  if (!TOKEN.test(token) || !PROVIDER_FILE_KINDS.includes(kind as ProviderFileKind)) {
    return new Response("Not found", { status: 404 });
  }
  const fileKind = kind as ProviderFileKind;
  const repo = publicRepo();
  if (!repo) return new Response("Unavailable", { status: 503 });
  const doc = await repo.byToken(token).catch(() => null);
  if (!doc || doc.status === "draft") return new Response("Not found", { status: 404 });
  const gate = (await cookies()).get(GATE_COOKIE)?.value;
  if (!verifyGateCookie(token, documentPasscode(doc), gate)) {
    return new Response(null, { status: 303, headers: { location: `/d/${token}`, "cache-control": "no-store" } });
  }

  const ipHash = hashIp(clientIp(request.headers));
  if (await isRateLimited(repo, ipHash, "view")) {
    return new Response("잠시 후 다시 시도해 주세요.", { status: 429, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  const settings = await repo.settings();
  const filePath = fileKind === "business-cert" ? settings.business_cert_path : settings.bankbook_path;
  const ext = filePath ? providerFileExt(filePath) : null;
  const bytes = filePath && ext ? await repo.getFile(filePath) : null;
  if (!bytes || !ext) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });

  await repo.addEvent({
    document_id: doc.id,
    kind: "view",
    ip_hash: ipHash,
    user_agent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
    detail: { file: fileKind },
  });
  return providerFileResponse(bytes, fileKind, ext);
}
