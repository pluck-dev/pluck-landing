import "./document.css";
import type {
  AnnexQuote,
  DocumentAnnex,
  DocumentItem,
  DocumentKind,
  DocumentOptions,
  DocumentProvider,
  DocumentStatus,
  QuoteOption,
  SelectedOption,
} from "@/lib/supabase/types";
import {
  bankAccountText,
  documentNumber,
  formatNumber,
  formatWon,
  kindLabels,
  koreanAmount,
  kstStamp,
  longDate,
} from "@/lib/documents/format";
import { annexHeading, isMultiOption, withRo } from "@/lib/documents/options";
import { contractPaperText } from "@/lib/documents/template";
import { DocumentBody } from "./body";
import { QrSvg } from "./qr";

/**
 * The document itself: one component for the admin preview, the public page
 * (/d/[token]), browser printing and the server PDF, so all four look the same.
 * Everything is rendered as React text (escaped); images are data: URLs.
 */
export type PaperDoc = {
  kind: DocumentKind;
  number: string | null;
  version: number;
  status: DocumentStatus;
  title: string;
  recipient_company: string;
  recipient_name: string;
  recipient_email: string;
  recipient_phone: string;
  recipient_business_number?: string;
  recipient_address: string;
  issue_date: string;
  valid_until: string | null;
  term_start: string | null;
  term_end: string | null;
  items: DocumentItem[];
  subtotal: number;
  vat: number;
  total: number;
  notes: string;
  payment_terms: string;
  body: string;
  options: DocumentOptions;
  annexes: DocumentAnnex[];
  quote_options: QuoteOption[] | null;
  selected_option: SelectedOption | null;
  signed_at: string | null;
  content_hash: string | null;
};

export type PaperSignature = {
  role: "client" | "provider";
  signer_name: string;
  signer_title: string;
  signed_at: string;
  /** data:image/png;base64,... */
  image: string | null;
};

type Props = {
  doc: PaperDoc;
  provider: DocumentProvider;
  signatures: PaperSignature[];
  /** Seal shown in the provider block before the document is sent (admin preview). */
  providerSeal?: string | null;
  /** Public URL encoded in the QR. null = not sent yet (placeholder box). */
  url: string | null;
};

export function DocumentPaper({ doc, provider, signatures, providerSeal, url }: Props) {
  const client = signatures.find((s) => s.role === "client") ?? null;
  const providerSig = signatures.find((s) => s.role === "provider") ?? null;
  const seal = providerSig?.image ?? providerSeal ?? null;
  const number = documentNumber(doc.number, doc.version);
  const kindLabel = kindLabels[doc.kind];
  const multi = isMultiOption(doc);
  const options = multi ? (doc.quote_options as QuoteOption[]) : [];
  const annexes = doc.kind === "contract" && Array.isArray(doc.annexes) ? doc.annexes : [];

  return (
    <article className={`doc-paper doc-${doc.kind} is-${doc.status}`} lang="ko">
      <PageMarginBoxes label={`${kindLabel} ${number}`} provider={provider.company_name} />
      {doc.status === "void" && (
        <div className="doc-void-mark" aria-label="무효 처리된 문서">
          무효
        </div>
      )}

      <header className="doc-head">
        <div className="doc-head-brand">
          <span className="doc-wordmark">PLUCK</span>
          <span className="doc-head-number">
            문서번호 <strong>{number}</strong>
          </span>
        </div>
        <div className="doc-qr">
          {url ? (
            <QrSvg value={url} label="이 문서의 원본 주소 QR 코드" />
          ) : (
            <span className="doc-qr-empty">발송 후 생성</span>
          )}
          <span className="doc-qr-caption">QR로 원본 확인</span>
        </div>
      </header>

      <h1 className={`doc-title ${doc.kind === "quote" ? "is-spaced" : ""}`}>
        {doc.kind === "quote"
          ? "견적서"
          : // 계약명이 "…계약서"로 끝나면(예: 고객사 양식 이름) 그 이름을 큰 제목으로 쓴다.
            /계약서$/.test((doc.title ?? "").trim())
            ? doc.title.trim()
            : contractPaperText(doc.options?.template).title}
      </h1>

      {doc.kind === "quote" ? (
        <QuoteTop doc={doc} provider={provider} seal={seal} />
      ) : (
        <ContractTop doc={doc} provider={provider} />
      )}

      {doc.kind === "quote" ? (
        <>
          {multi ? (
            <>
              {options.map((option, i) => (
                <OptionBlock
                  key={option.id}
                  option={option}
                  index={i}
                  approved={doc.selected_option?.id === option.id}
                  decided={Boolean(doc.selected_option)}
                />
              ))}
              {doc.notes && (
                <section className="doc-terms">
                  <div className="doc-term">
                    <h2>비고</h2>
                    <p>{doc.notes}</p>
                  </div>
                </section>
              )}
            </>
          ) : (
            <>
              <Items doc={doc} />
              <Terms doc={doc} />
            </>
          )}
          <section className="doc-sign-area" aria-label="승인">
            <p className="doc-sign-lead">
              {!multi
                ? "위 견적 내용을 확인하고 승인합니다."
                : doc.selected_option
                  ? `위 견적 중 ${withRo(doc.selected_option.name)} 확인하고 승인합니다.`
                  : "위 견적 중 선택한 안으로 확인하고 승인합니다."}
            </p>
            <div className="doc-sigs">
              <SignatureBlock
                role="공급자"
                company={provider.company_name}
                person={`대표 ${provider.representative}`}
                image={seal}
                signedAt={providerSig?.signed_at ?? null}
                stamp
              />
              <SignatureBlock
                role="승인 (고객)"
                company={doc.recipient_company || doc.recipient_name}
                person={client ? signerLine(client) : doc.recipient_name}
                image={client?.image ?? null}
                signedAt={client?.signed_at ?? null}
              />
            </div>
          </section>
        </>
      ) : (
        <>
          <DocumentBody body={doc.body} />
          <section className="doc-sign-area" aria-label="서명">
            <p className="doc-sign-lead">
              위 계약을 증명하기 위하여 계약서를 작성하고 양 당사자가 전자서명한다.
            </p>
            <p className="doc-sign-date">{longDate(doc.issue_date)}</p>
            <div className="doc-sigs">
              <SignatureBlock
                role="갑 (발주자)"
                company={doc.recipient_company || doc.recipient_name}
                person={client ? signerLine(client) : doc.recipient_name}
                address={doc.recipient_address}
                bizNo={doc.recipient_business_number ?? ""}
                phone={doc.recipient_phone}
                email={doc.recipient_email}
                image={client?.image ?? null}
                signedAt={client?.signed_at ?? null}
              />
              <SignatureBlock
                role="을 (수급자)"
                company={provider.company_name}
                person={`대표 ${provider.representative}`}
                address={provider.address}
                bizNo={provider.business_number}
                phone={provider.phone}
                email={provider.email}
                image={seal}
                signedAt={providerSig?.signed_at ?? null}
                stamp
              />
            </div>
          </section>
          {doc.signed_at && doc.content_hash && <Audit doc={doc} signatures={signatures} />}
          {annexes.length > 0
            ? annexes.map((annex, i) => <Annex key={annex.id} annex={annex} index={i} />)
            : // Before 0006 every contract printed its items as one unnumbered 별첨.
              doc.items.length > 0 && (
                <section className="doc-annex">
                  <h2 className="doc-annex-title">별첨. 견적 내역</h2>
                  <Items doc={doc} />
                </section>
              )}
        </>
      )}

      {doc.kind === "quote" && doc.signed_at && doc.content_hash && (
        <Audit doc={doc} signatures={signatures} />
      )}
    </article>
  );
}

function signerLine(s: PaperSignature) {
  return s.signer_title ? `${s.signer_title} ${s.signer_name}` : s.signer_name;
}

/** @page header/footer text (Chrome prints margin boxes; numbers are n / N). */
function PageMarginBoxes({ label, provider }: { label: string; provider: string }) {
  const clean = (v: string) => v.replace(/[^\p{L}\p{N} ()\-.·]/gu, "").slice(0, 80);
  const css = `@page{@top-left{content:"${clean(provider)}"}@top-right{content:"${clean(label)}"}@bottom-right{content:counter(page) " / " counter(pages)}}`;
  return <style>{css}</style>;
}

function QuoteTop({
  doc,
  provider,
  seal,
}: {
  doc: PaperDoc;
  provider: DocumentProvider;
  seal: string | null;
}) {
  return (
    <>
      <section className="doc-parties">
        <div className="doc-to">
          <p className="doc-to-name">
            <strong>{doc.recipient_company || doc.recipient_name || "고객"}</strong> 귀하
          </p>
          <dl className="doc-kv">
            {doc.recipient_company && doc.recipient_name && (
              <Row k="담당자" v={doc.recipient_name} />
            )}
            {doc.recipient_business_number && <Row k="사업자번호" v={doc.recipient_business_number} />}
            {doc.recipient_phone && <Row k="연락처" v={doc.recipient_phone} />}
            {doc.recipient_email && <Row k="이메일" v={doc.recipient_email} />}
            <Row k="견적일" v={longDate(doc.issue_date)} />
            {doc.valid_until && <Row k="유효기간" v={`${longDate(doc.valid_until)}까지`} />}
            {doc.options?.duration && <Row k="예상 기간" v={doc.options.duration} />}
          </dl>
          {doc.title && <p className="doc-to-title">건명: {doc.title}</p>}
          <p className="doc-to-lead">아래와 같이 견적합니다.</p>
        </div>
        <ProviderTable provider={provider} seal={seal} />
      </section>

      {isMultiOption(doc) ? (
        <OptionCompare doc={doc} />
      ) : (
        <div className="doc-sum">
          <span className="doc-sum-label">
            합계 금액
            <small>부가세 포함</small>
          </span>
          <span className="doc-sum-korean">{koreanAmount(doc.total)}</span>
          <span className="doc-sum-number">₩{formatNumber(doc.total)}</span>
        </div>
      )}
    </>
  );
}

/** 안별 합계 비교 (multi-option quotes): one row per option, the approved one marked. */
function OptionCompare({ doc }: { doc: PaperDoc }) {
  const options = doc.quote_options ?? [];
  return (
    <table className="doc-compare">
      <caption>안별 합계 비교</caption>
      <thead>
        <tr>
          <th scope="col">안</th>
          <th scope="col">공급가액</th>
          <th scope="col">부가세</th>
          <th scope="col">합계 (부가세 포함)</th>
        </tr>
      </thead>
      <tbody>
        {options.map((o) => {
          const approved = doc.selected_option?.id === o.id;
          return (
            <tr key={o.id} className={approved ? "is-approved" : undefined}>
              <th scope="row">
                {o.name}
                {approved && <span className="doc-approved-mark">승인안</span>}
              </th>
              <td>{formatWon(o.subtotal)}</td>
              <td>{formatWon(o.vat)}</td>
              <td className="doc-compare-total">{formatWon(o.total)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function OptionBlock({
  option,
  index,
  approved,
  decided,
}: {
  option: QuoteOption;
  index: number;
  approved: boolean;
  decided: boolean;
}) {
  return (
    <section
      className={`doc-option${approved ? " is-approved" : ""}${decided && !approved ? " is-other" : ""}`}
      aria-label={option.name}
      data-option-index={index}
    >
      <div className="doc-option-head">
        <h2 className="doc-option-name">{option.name}</h2>
        {approved && <span className="doc-approved-mark">승인안</span>}
        <span className="doc-option-total">₩{formatNumber(option.total)}</span>
      </div>
      {option.summary && <p className="doc-option-summary">{option.summary}</p>}
      {option.duration && <p className="doc-option-duration">예상 기간: {option.duration}</p>}
      <ItemsTable items={option.items} subtotal={option.subtotal} vat={option.vat} total={option.total} />
      {option.payment_terms && (
        <div className="doc-term doc-option-terms">
          <h2>결제 조건</h2>
          <p>{option.payment_terms}</p>
        </div>
      )}
    </section>
  );
}

function Annex({ annex, index }: { annex: DocumentAnnex; index: number }) {
  return (
    <section className="doc-annex doc-annex-page" aria-label={annexHeading(index, annex.title)}>
      <h2 className="doc-annex-heading">{annexHeading(index, annex.title)}</h2>
      {annex.body && <DocumentBody body={annex.body} />}
      {annex.kind === "quote" && annex.quote && <AnnexQuoteView quote={annex.quote} />}
    </section>
  );
}

function AnnexQuoteView({ quote }: { quote: AnnexQuote }) {
  const source = quote.quote_id
    ? `견적서 ${documentNumber(quote.number, quote.version)}${quote.option_name ? ` · ${quote.option_name}` : ""}`
    : "견적 내역";
  return (
    <div className="doc-annex-quote">
      <p className="doc-annex-source">
        {source}
        {quote.title ? ` · ${quote.title}` : ""}
      </p>
      <ItemsTable items={quote.items} subtotal={quote.subtotal} vat={quote.vat} total={quote.total} />
      {quote.payment_terms && (
        <div className="doc-term doc-option-terms">
          <h2>결제 조건</h2>
          <p>{quote.payment_terms}</p>
        </div>
      )}
    </div>
  );
}

function ProviderTable({ provider, seal }: { provider: DocumentProvider; seal: string | null }) {
  return (
    <table className="doc-provider">
      <caption>공급자</caption>
      <tbody>
        <tr>
          <th scope="row">상호</th>
          <td>{provider.company_name}</td>
        </tr>
        <tr>
          <th scope="row">대표자</th>
          <td className="doc-provider-rep">
            {provider.representative}
            <span className="doc-seal-slot">
              (인)
              {seal && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={seal} alt="공급자 도장" className="doc-seal-img" />
              )}
            </span>
          </td>
        </tr>
        <tr>
          <th scope="row">사업자등록번호</th>
          <td>{provider.business_number}</td>
        </tr>
        <tr>
          <th scope="row">주소</th>
          <td>{provider.address}</td>
        </tr>
        {/* 0013: 표준 견적서 공급자란 순서(주소 다음 업태·종목). 옛 스냅샷엔 없음 → 줄 없음. */}
        {provider.business_type && (
          <tr>
            <th scope="row">업태</th>
            <td>{provider.business_type}</td>
          </tr>
        )}
        {provider.business_item && (
          <tr>
            <th scope="row">종목</th>
            <td>{provider.business_item}</td>
          </tr>
        )}
        <tr>
          <th scope="row">연락처</th>
          <td>{provider.phone}</td>
        </tr>
        <tr>
          <th scope="row">이메일</th>
          <td>{provider.email}</td>
        </tr>
        {bankAccountText(provider) && (
          <tr>
            <th scope="row">입금 계좌</th>
            <td>{bankAccountText(provider)}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

function ContractTop({ doc, provider }: { doc: PaperDoc; provider: DocumentProvider }) {
  const client = doc.recipient_company || doc.recipient_name || "발주자";
  const term =
    doc.term_start && doc.term_end
      ? `${longDate(doc.term_start)} ~ ${longDate(doc.term_end)}`
      : doc.term_start
        ? `${longDate(doc.term_start)}부터`
        : "본문 계약 기간 조항에 따름";
  return (
    <>
      <p className="doc-contract-lead">
        {client}(이하 &quot;갑&quot;)과 {provider.company_name}(이하 &quot;을&quot;)은 {contractPaperText(doc.options?.template).lead} 다음과 같이 계약을 체결한다.
      </p>
      <table className="doc-overview">
        <tbody>
          <tr>
            <th scope="row">계약명</th>
            <td>{doc.title || "외주 개발"}</td>
          </tr>
          <tr>
            <th scope="row">계약 금액</th>
            <td>
              <strong>{koreanAmount(doc.total)}</strong> (₩{formatNumber(doc.total)}, 부가세 포함)
            </td>
          </tr>
          {bankAccountText(provider) && (
            <tr>
              <th scope="row">입금 계좌</th>
              <td>{bankAccountText(provider)}</td>
            </tr>
          )}
          <tr>
            <th scope="row">계약 기간</th>
            <td>{term}</td>
          </tr>
          <tr>
            <th scope="row">계약일</th>
            <td>{longDate(doc.issue_date)}</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

function Items({ doc }: { doc: PaperDoc }) {
  return <ItemsTable items={doc.items} subtotal={doc.subtotal} vat={doc.vat} total={doc.total} />;
}

function ItemsTable({
  items,
  subtotal,
  vat,
  total,
}: {
  items: DocumentItem[];
  subtotal: number;
  vat: number;
  total: number;
}) {
  return (
    <>
      <table className="doc-items">
        <colgroup>
          <col className="c-no" />
          <col className="c-name" />
          <col className="c-qty" />
          <col className="c-unit" />
          <col className="c-price" />
          <col className="c-amount" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">번호</th>
            <th scope="col">품목 · 내용</th>
            <th scope="col">수량</th>
            <th scope="col">단위</th>
            <th scope="col">단가</th>
            <th scope="col">금액</th>
          </tr>
        </thead>
        <tbody>
          {items.length ? (
            items.map((item, i) => {
              // 단가 0원 줄 = 범위 항목(금액은 '일괄' 줄에 포함). 0을 늘어놓지 않고 "포함"으로 보여 준다.
              const included = !Number(item.unit_price) && !Number(item.amount);
              return (
                <tr key={i}>
                  <td className="t-c" data-label="번호">{i + 1}</td>
                  <td className="t-name" data-label="품목">
                    <strong>{item.name}</strong>
                    {item.description && <span className="doc-item-desc">{item.description}</span>}
                  </td>
                  <td className="t-r" data-label="수량">{included ? "" : formatNumber(item.qty)}</td>
                  <td className="t-c" data-label="단위">{included ? "" : item.unit}</td>
                  <td className="t-r" data-label="단가">{included ? "" : formatNumber(item.unit_price)}</td>
                  <td className="t-r t-amount" data-label="금액">{included ? "포함" : formatNumber(item.amount)}</td>
                </tr>
              );
            })
          ) : (
            <tr>
              <td colSpan={6} className="t-c doc-muted">품목이 없습니다.</td>
            </tr>
          )}
        </tbody>
      </table>
      <table className="doc-totals">
        <tbody>
          <tr>
            <th scope="row">공급가액</th>
            <td>{formatWon(subtotal)}</td>
          </tr>
          <tr>
            <th scope="row">부가세 (10%)</th>
            <td>{formatWon(vat)}</td>
          </tr>
          <tr className="is-total">
            <th scope="row">합계</th>
            <td>{formatWon(total)}</td>
          </tr>
        </tbody>
      </table>
    </>
  );
}

function Terms({ doc }: { doc: PaperDoc }) {
  if (!doc.payment_terms && !doc.notes) return null;
  return (
    <section className="doc-terms">
      {doc.payment_terms && (
        <div className="doc-term">
          <h2>결제 조건</h2>
          <p>{doc.payment_terms}</p>
        </div>
      )}
      {doc.notes && (
        <div className="doc-term">
          <h2>비고</h2>
          <p>{doc.notes}</p>
        </div>
      )}
    </section>
  );
}

function SignatureBlock({
  role,
  company,
  person,
  address,
  bizNo,
  phone,
  email,
  image,
  signedAt,
  stamp = false,
}: {
  role: string;
  company: string;
  person: string;
  address?: string;
  bizNo?: string;
  /** 계약서: 제31조 통지 조항이 "계약서에 적힌 연락처(전자우편 포함)"를 가리키므로 양쪽 모두 적는다. */
  phone?: string;
  email?: string;
  image: string | null;
  signedAt: string | null;
  stamp?: boolean;
}) {
  return (
    <div className={`doc-sig ${image ? "is-signed" : ""}`}>
      <p className="doc-sig-role">{role}</p>
      <dl className="doc-kv">
        <Row k="상호" v={company} />
        {bizNo !== undefined && <Row k="사업자번호" v={bizNo} />}
        {address !== undefined && <Row k="주소" v={address} />}
        {phone !== undefined && <Row k="연락처" v={phone} />}
        {email !== undefined && <Row k="이메일" v={email} />}
        <Row k={stamp ? "대표자" : "서명자"} v={person} />
      </dl>
      <div className="doc-sig-line">
        <span className="doc-sig-hint">{stamp ? "(인)" : "(서명)"}</span>
        {image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={`${role} 서명`} className={stamp ? "doc-sig-seal" : "doc-sig-img"} />
        )}
      </div>
      <p className="doc-sig-date">{signedAt ? kstStamp(signedAt) : " "}</p>
    </div>
  );
}

function Audit({ doc, signatures }: { doc: PaperDoc; signatures: PaperSignature[] }) {
  const hash = doc.content_hash ?? "";
  return (
    <section className="doc-audit" aria-label="전자서명 기록">
      <h2>전자서명 기록</h2>
      <dl className="doc-kv">
        {signatures.map((s) => (
          <Row
            key={s.role}
            k={s.role === "client" ? "고객 서명" : "공급자 서명"}
            v={`${signerLine(s)} · ${kstStamp(s.signed_at)}`}
          />
        ))}
        <Row k="문서 해시" v={`SHA-256 ${hash.slice(0, 32)} ${hash.slice(32)}`} />
      </dl>
      <p className="doc-muted">
        서명 시점의 문서 내용으로 계산한 값입니다. 내용이 한 글자라도 바뀌면 값이 달라집니다.
      </p>
    </section>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="doc-kv-row">
      <dt>{k}</dt>
      <dd>{v || " "}</dd>
    </div>
  );
}
