import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import { after, connection } from "next/server";
import { DocumentPaper } from "@/components/documents/paper";
import { RevisionDiff, RevisionHistory } from "@/components/documents/revisions";
import { documentPasscode, formatWon, passcodeHint, passcodeKind, isExpired, kindLabels, longDate, statusLabel } from "@/lib/documents/format";
import { publicRepo } from "@/lib/documents/repo";
import { isRevisable, revisionViews } from "@/lib/documents/revisions";
import {
  clientIp,
  contentHash,
  GATE_COOKIE,
  hashIp,
  isRateLimited,
  notifyDocument,
  paperSignatures,
  pngDataUrl,
  providerOf,
  publicUrl,
  verifyGateCookie,
  verifyRenderTicket,
} from "@/lib/documents/service";
import { DocumentGate } from "./gate";
import { optionsOf, withRo } from "@/lib/documents/options";
import { OptionPickButton, PrintButton, SignFlow, SignTrigger } from "./sign-flow";
import { RevisionAnswer, RevisionEditorButton, RevisionWithdraw } from "./revision-flow";
import "./view.css";

const TOKEN = /^[A-Za-z0-9_-]{22,64}$/;

/**
 * Link previews (카카오톡·문자·SNS). Only the document KIND is revealed — never the title,
 * client, number or amounts — because the preview is shown before the 열람 비밀번호 gate.
 * Unknown tokens and drafts get the neutral "문서" card (no enumeration).
 * Note: 카카오톡 caches previews per URL; a link already shared keeps its old card.
 */
export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { token } = await params;
  let kind: "quote" | "contract" | null = null;
  let hint = "열람 비밀번호";
  if (TOKEN.test(token)) {
    const doc = await publicRepo()?.byToken(token).catch(() => null);
    if (doc && doc.status !== "draft") {
      kind = doc.kind;
      hint = `열람 비밀번호(${passcodeHint(doc)})`;
    }
  }
  const label = kind === "quote" ? "견적서" : kind === "contract" ? "계약서" : "문서";
  const title = `${label} · 플럭(PLUCK)`;
  const description = `플럭(PLUCK)에서 보낸 ${label}예요. 링크를 열고 ${hint}를 입력해 주세요.`;
  const image = { url: `/og/${kind ?? "document"}.png`, width: 1200, height: 630, alt: `플럭(PLUCK) ${label}` };
  return {
    title: { absolute: title },
    description,
    robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
    referrer: "no-referrer",
    openGraph: { type: "website", siteName: "플럭(PLUCK)", locale: "ko_KR", title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

/**
 * Public document page. No login: the 192-bit token in the URL is the only key.
 * Drafts and unknown tokens get the same "not found" notice (no enumeration).
 * ?render=<ticket> is the server PDF renderer (print view, no view counting).
 * Everyone else first passes the 열람 비밀번호 gate (보낸 날짜 YYYYMMDD → cookie); until
 * then the response holds nothing from the document, and no view is counted or alerted.
 */
export default async function DocumentPage({ params, searchParams }: Props) {
  await connection();
  const { token } = await params;
  const sp = await searchParams;
  const ticket = typeof sp.render === "string" ? sp.render : null;

  if (!TOKEN.test(token)) return <Notice title="문서를 찾을 수 없어요" body="주소가 정확한지 확인해 주세요." />;
  const repo = publicRepo();
  if (!repo) return <Notice title="지금은 문서를 열 수 없어요" body="잠시 후 다시 시도해 주세요." />;

  const rendering = verifyRenderTicket(token, ticket);
  const doc = await repo.byToken(token).catch(() => null);
  if (!doc || (doc.status === "draft" && !rendering)) {
    return <Notice title="문서를 찾을 수 없어요" body="주소가 정확한지, 또는 아직 발송 전인 문서인지 확인해 주세요." />;
  }

  if (!rendering) {
    const gate = (await cookies()).get(GATE_COOKIE)?.value;
    if (!verifyGateCookie(token, documentPasscode(doc), gate)) return <DocumentGate token={token} mode={passcodeKind(doc)} />;
  }

  const requestHeaders = await headers();
  const ipHash = hashIp(clientIp(requestHeaders));
  const userAgent = requestHeaders.get("user-agent")?.slice(0, 500) ?? null;

  if (!rendering && (await isRateLimited(repo, ipHash, "view"))) {
    return <Notice title="잠시 후 다시 열어 주세요" body="짧은 시간에 너무 많이 열렸어요." />;
  }

  const [settings, sigRows, revisionRows] = await Promise.all([
    repo.settings(),
    repo.signatures(doc.id),
    doc.kind === "contract" && !rendering ? repo.revisions(doc.id).catch(() => []) : Promise.resolve([]),
  ]);
  const provider = providerOf(doc, settings);
  const signatures = await paperSignatures(repo, sigRows);
  const providerSeal =
    doc.status === "draft" && settings.signature_path
      ? pngDataUrl(await repo.getFile(settings.signature_path))
      : null;
  const url = publicUrl(doc.public_token);

  const paper = (
    <DocumentPaper
      doc={doc}
      provider={provider}
      signatures={signatures}
      providerSeal={providerSeal}
      url={doc.status === "draft" ? null : url}
    />
  );

  if (rendering) {
    return <main className="docv is-render">{paper}</main>;
  }

  if (doc.status !== "void") {
    after(async () => {
      const now = new Date().toISOString();
      const first = !doc.viewed_at;
      await repo.update(doc.id, {
        view_count: doc.view_count + 1,
        last_viewed_at: now,
        viewed_at: doc.viewed_at ?? now,
        status: doc.status === "sent" ? "viewed" : doc.status,
      }).catch((e) => console.error("[documents] view update failed", e));
      await repo.addEvent({ document_id: doc.id, kind: "view", ip_hash: ipHash, user_agent: userAgent });
      if (first) await notifyDocument(doc, "viewed");
    });
  }

  const kind = kindLabels[doc.kind];
  const expired = isExpired(doc.kind, doc.valid_until);
  const open = (doc.status === "sent" || doc.status === "viewed") && !expired;
  // 계약서 문구 수정 (0007): while a proposal waits for the other side, nobody signs.
  const revisions = revisionViews(revisionRows);
  const pendingRevision = revisions.find((r) => r.status === "pending") ?? null;
  const revisable = isRevisable(doc);
  const signable = open && !pendingRevision;
  const expectedHash = contentHash(doc, provider);
  const names = { client: "고객", provider: provider.company_name };
  const client = signatures.find((s) => s.role === "client");
  const signLabel = doc.kind === "quote" ? "승인하기" : "서명하기";
  const options = optionsOf(doc);
  const choices = options.map((o) => ({ id: o.id, name: o.name, total: o.total }));
  let successor: string | null = null;
  if (doc.status === "void" && doc.superseded_by) {
    const next = await repo.get(doc.superseded_by).catch(() => null);
    if (next && next.status !== "draft" && next.status !== "void") successor = publicUrl(next.public_token);
  }

  return (
    <main className="docv">
      <div className="docv-bar doc-screen-only">
        <div className="docv-bar-inner">
          <span className="docv-brand">PLUCK</span>
          <span className={`docv-status is-${doc.status}`}>
            {kind} · {statusLabel(doc.kind, doc.status)}
          </span>
        </div>
      </div>

      <div className="docv-wrap">
        {doc.status === "void" ? (
          <p className="docv-notice is-void doc-screen-only" role="status">
            무효 처리된 {kind}예요. 이 문서로는 {doc.kind === "quote" ? "승인" : "서명"}할 수 없어요.
            {successor && (
              <>
                {" "}
                <a href={successor}>새 버전 열기</a>
              </>
            )}
          </p>
        ) : expired && doc.status !== "signed" ? (
          <p className="docv-notice is-expired doc-screen-only" role="status">
            유효기간({longDate(doc.valid_until)})이 지난 견적서예요. 승인하려면 새 견적서를 요청해 주세요.
          </p>
        ) : doc.status === "signed" && client ? (
          <p className="docv-notice is-signed doc-screen-only" role="status">
            {client.signer_name}님이 {doc.selected_option ? `${withRo(doc.selected_option.name)} ` : ""}
            {doc.kind === "quote" ? "승인" : "서명"}을 마쳤어요. 서명된 PDF를 내려받아 보관해 주세요.
          </p>
        ) : null}

        <div className="docv-actions doc-screen-only">
          <a className="button button-ghost docv-btn" href={`/d/${doc.public_token}/pdf`} download>
            PDF 다운로드
          </a>
          {/* 0011: current settings files, after the gate only (this page), never printed. */}
          {settings.business_cert_path && (
            <a className="button button-ghost docv-btn" href={`/d/${doc.public_token}/files/business-cert`} download>
              사업자등록증 받기
            </a>
          )}
          {settings.bankbook_path && (
            <a className="button button-ghost docv-btn" href={`/d/${doc.public_token}/files/bankbook`} download>
              통장 사본 받기
            </a>
          )}
          <PrintButton />
          {revisable && !pendingRevision && (
            <RevisionEditorButton
              token={doc.public_token}
              expectedHash={expectedHash}
              initialBody={doc.body}
              defaultName={doc.recipient_name}
              label="문구 수정 요청"
            />
          )}
          {signable && (
            <SignFlow
              token={doc.public_token}
              expectedHash={expectedHash}
              kind={doc.kind}
              label={signLabel}
              defaultName={doc.recipient_name}
              defaultTitle={doc.recipient_company}
              options={choices}
            />
          )}
        </div>

        {options.length > 0 && (
          <section className="docv-options doc-screen-only" aria-label="안별 비교">
            <h2 className="docv-options-title">
              {doc.selected_option ? `${withRo(doc.selected_option.name)} 승인했어요` : `${options.length}가지 안을 비교해 보세요`}
            </h2>
            <div className="docv-options-grid">
              {options.map((o) => {
                const approved = doc.selected_option?.id === o.id;
                return (
                  <article
                    key={o.id}
                    className={`docv-option${approved ? " is-approved" : ""}${doc.selected_option && !approved ? " is-other" : ""}`}
                  >
                    <header>
                      <h3>{o.name}</h3>
                      {approved && <span className="docv-option-mark">승인안</span>}
                    </header>
                    {o.summary && <p className="docv-option-summary">{o.summary}</p>}
                    <dl>
                      <div>
                        <dt>공급가액</dt>
                        <dd>{formatWon(o.subtotal)}</dd>
                      </div>
                      <div>
                        <dt>부가세</dt>
                        <dd>{formatWon(o.vat)}</dd>
                      </div>
                      <div className="is-total">
                        <dt>합계</dt>
                        <dd>{formatWon(o.total)}</dd>
                      </div>
                    </dl>
                    <p className="docv-option-terms">{o.payment_terms}</p>
                    <p className="docv-option-count">품목 {o.items.length}개 · 아래 문서에서 자세히</p>
                    {signable && <OptionPickButton optionId={o.id} label={`${withRo(o.name)} 승인`} />}
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {pendingRevision && (
          <section className="docv-rev doc-screen-only" aria-label="수정 제안" data-testid="pending-revision">
            {pendingRevision.author === "provider" ? (
              <>
                <h2 className="docv-rev-title">{provider.company_name}에서 문구 수정을 제안했어요</h2>
                <p className="docv-rev-lead">
                  확인하고 동의하면 계약서에 바로 반영돼요. 고치고 싶은 곳이 있으면 다시 제안해 주세요.
                </p>
              </>
            ) : (
              <>
                <h2 className="docv-rev-title">보낸 수정 요청을 확인하고 있어요</h2>
                <p className="docv-rev-lead">{provider.company_name}에서 동의하면 계약서에 반영돼요.</p>
              </>
            )}
            {pendingRevision.memo && <p className="docv-rev-memo">“{pendingRevision.memo}”</p>}
            <RevisionDiff before={pendingRevision.body_before} after={pendingRevision.body_after} />
            {pendingRevision.author === "provider" ? (
              <RevisionAnswer
                token={doc.public_token}
                revisionId={pendingRevision.id}
                expectedHash={expectedHash}
                proposedBody={pendingRevision.body_after}
                defaultName={doc.recipient_name}
              />
            ) : (
              <RevisionWithdraw token={doc.public_token} revisionId={pendingRevision.id} />
            )}
            <p className="docv-rev-block" role="status">
              수정 제안이 정리되기 전에는 서명할 수 없어요.
            </p>
          </section>
        )}

        <div className="docv-sheet">{paper}</div>

        {revisions.length > 0 && (
          <section className="docv-rev-log doc-screen-only" aria-label="수정 이력">
            <h2 className="docv-rev-title">수정 이력 {revisions.length}건</h2>
            <p className="docv-rev-lead">
              {doc.body_revision > 0
                ? `지금 보이는 계약서는 수정 ${doc.body_revision}번을 반영한 문구예요. 항목을 누르면 바뀐 곳이 보여요.`
                : "항목을 누르면 바뀐 곳이 보여요."}
            </p>
            <RevisionHistory revisions={revisions} names={names} />
          </section>
        )}

        {open && pendingRevision && (
          <div className="docv-end doc-screen-only">
            <p>수정 제안이 정리되면 서명할 수 있어요.</p>
          </div>
        )}

        {signable && (
          <div className="docv-end doc-screen-only">
            <p>끝까지 읽으셨다면 {doc.kind === "quote" ? "승인" : "서명"}해 주세요.</p>
            <SignTrigger label={options.length ? "안을 골라 승인하기" : signLabel} />
          </div>
        )}

        <p className="docv-foot doc-screen-only">
          문의 {provider.email} · {provider.phone}
        </p>
      </div>
    </main>
  );
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <main className="docv">
      <div className="docv-empty">
        <span className="docv-brand">PLUCK</span>
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
    </main>
  );
}
