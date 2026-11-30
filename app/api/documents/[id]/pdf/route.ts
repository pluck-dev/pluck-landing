import { getAdmin } from "@/lib/crm/auth";
import { adminRepo } from "@/lib/documents/repo";
import { pdfFileName, pdfResponse, renderPdf } from "@/lib/documents/pdf";
import { createRenderTicket } from "@/lib/documents/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UUID = /^[0-9a-f-]{36}$/i;

/** Admin PDF (any status, drafts included). ?inline opens it in the browser for printing. */
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new Response("Not found", { status: 404 });
  const admin = await getAdmin();
  if (!admin) return new Response("Forbidden", { status: 403 });
  const repo = adminRepo(admin.supabase);
  const doc = await repo.get(id).catch(() => null);
  if (!doc) return new Response("Not found", { status: 404 });
  const ticket = createRenderTicket(doc.public_token);
  if (!ticket) return new Response("Unavailable", { status: 503 });
  const origin = new URL(request.url).origin;
  try {
    const pdf = await renderPdf(`${origin}/d/${doc.public_token}?render=${encodeURIComponent(ticket)}`);
    const inline = new URL(request.url).searchParams.has("inline");
    return pdfResponse(pdf, pdfFileName(doc.number, doc.version, doc.kind), inline);
  } catch (error) {
    console.error("[documents] admin pdf failed", error);
    return new Response(`PDF를 만들지 못했어요: ${(error as Error).message}`, {
      status: 500,
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
}
