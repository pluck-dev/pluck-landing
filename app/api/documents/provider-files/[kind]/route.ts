import { getAdmin } from "@/lib/crm/auth";
import { PROVIDER_FILE_KINDS, type ProviderFileKind } from "@/lib/documents/format";
import { adminRepo } from "@/lib/documents/repo";
import { providerFileExt, providerFileResponse } from "@/lib/documents/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Admin copy of the 사업자등록증 / 통장 사본 (settings preview + document view buttons).
 * ?inline shows it in the browser (image preview) instead of downloading. Not logged.
 */
export async function GET(request: Request, ctx: { params: Promise<{ kind: string }> }) {
  const { kind } = await ctx.params;
  if (!PROVIDER_FILE_KINDS.includes(kind as ProviderFileKind)) return new Response("Not found", { status: 404 });
  const admin = await getAdmin();
  if (!admin) return new Response("Forbidden", { status: 403 });
  const repo = adminRepo(admin.supabase);
  const settings = await repo.settings();
  const filePath = kind === "business-cert" ? settings.business_cert_path : settings.bankbook_path;
  const ext = filePath ? providerFileExt(filePath) : null;
  const bytes = filePath && ext ? await repo.getFile(filePath) : null;
  if (!bytes || !ext) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  const response = providerFileResponse(bytes, kind as ProviderFileKind, ext);
  if (new URL(request.url).searchParams.has("inline")) {
    response.headers.set("content-disposition", response.headers.get("content-disposition")!.replace(/^attachment/, "inline"));
  }
  return response;
}
