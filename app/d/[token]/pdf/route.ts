import { cookies } from "next/headers";
import { documentPasscode } from "@/lib/documents/format";
import { publicRepo } from "@/lib/documents/repo";
import { pdfFileName, pdfResponse, renderPdf } from "@/lib/documents/pdf";
import {
  clientIp,
  createRenderTicket,
  GATE_COOKIE,
  hashIp,
  isRateLimited,
  verifyGateCookie,
} from "@/lib/documents/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
// Cold start of the serverless Chromium + one page render.
export const maxDuration = 60;

const TOKEN = /^[A-Za-z0-9_-]{22,64}$/;

/**
 * Public PDF of a sent / signed document (same page, printed by headless Chromium).
 * Needs the 열람 비밀번호 gate cookie; without it the visitor is sent to the gate.
 * Chromium itself opens the page with a render ticket, not the cookie.
 */
export async function GET(request: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!TOKEN.test(token)) return new Response("Not found", { status: 404 });
  const repo = publicRepo();
  if (!repo) return new Response("Unavailable", { status: 503 });
  const doc = await repo.byToken(token).catch(() => null);
  if (!doc || doc.status === "draft") return new Response("Not found", { status: 404 });
  const gate = (await cookies()).get(GATE_COOKIE)?.value;
  if (!verifyGateCookie(token, documentPasscode(doc), gate)) {
    return new Response(null, { status: 303, headers: { location: `/d/${token}`, "cache-control": "no-store" } });
  }

  const ipHash = hashIp(clientIp(request.headers));
  if (await isRateLimited(repo, ipHash, "pdf")) {
    return new Response("잠시 후 다시 시도해 주세요.", { status: 429, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  const ticket = createRenderTicket(token);
  if (!ticket) return new Response("Unavailable", { status: 503 });

  const origin = new URL(request.url).origin;
  try {
    const pdf = await renderPdf(`${origin}/d/${token}?render=${encodeURIComponent(ticket)}`);
    await repo.addEvent({
      document_id: doc.id,
      kind: "pdf",
      ip_hash: ipHash,
      user_agent: request.headers.get("user-agent")?.slice(0, 500) ?? null,
    });
    const inline = new URL(request.url).searchParams.has("inline");
    return pdfResponse(pdf, pdfFileName(doc.number, doc.version, doc.kind), inline);
  } catch (error) {
    console.error("[documents] pdf failed", error);
    return new Response("PDF를 만들지 못했어요. 화면의 '인쇄'에서 'PDF로 저장'을 이용해 주세요.", {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}
