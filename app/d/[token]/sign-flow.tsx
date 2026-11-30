"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { SignaturePad, type SignaturePadHandle } from "@/components/documents/signature-pad";
import { formatWon } from "@/lib/documents/format";
import { withRo } from "@/lib/documents/options";
import { signDocument } from "./actions";

const OPEN_EVENT = "pluck-doc-sign-open";

export function PrintButton() {
  return (
    <button type="button" className="button button-ghost docv-btn" onClick={() => window.print()}>
      인쇄
    </button>
  );
}

type OpenDetail = { optionId?: string };

/** "B안으로 승인" on an option card: opens the sign dialog with that option chosen. */
export function OptionPickButton({ optionId, label }: { optionId: string; label: string }) {
  return (
    <button
      type="button"
      className="button button-primary docv-btn docv-option-pick"
      onClick={() => window.dispatchEvent(new CustomEvent<OpenDetail>(OPEN_EVENT, { detail: { optionId } }))}
    >
      {label}
    </button>
  );
}

/** Second "서명하기" button at the end of the document (opens the same dialog). */
export function SignTrigger({ label }: { label: string }) {
  return (
    <button
      type="button"
      className="button button-primary docv-btn"
      onClick={() => window.dispatchEvent(new Event(OPEN_EVENT))}
    >
      {label}
    </button>
  );
}

export function SignFlow({
  token,
  expectedHash,
  kind,
  label,
  defaultName,
  defaultTitle,
  options = [],
}: {
  token: string;
  expectedHash: string;
  kind: "quote" | "contract";
  label: string;
  defaultName: string;
  defaultTitle: string;
  /** 안별 견적: the client must pick one before signing. */
  options?: { id: string; name: string; total: number }[];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const pad = useRef<SignaturePadHandle>(null);
  const router = useRouter();
  const [hasInk, setHasInk] = useState(false);
  const [name, setName] = useState(defaultName);
  const [title, setTitle] = useState(defaultTitle);
  const [agree, setAgree] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [optionId, setOptionId] = useState<string | null>(null);
  const chosen = options.find((o) => o.id === optionId) ?? null;
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const open = (e: Event) => {
      const detail = (e as CustomEvent<OpenDetail | null>).detail;
      if (detail?.optionId) setOptionId(detail.optionId);
      dialog.current?.showModal();
    };
    window.addEventListener(OPEN_EVENT, open);
    return () => window.removeEventListener(OPEN_EVENT, open);
  }, []);

  const verb = kind === "quote" ? "승인" : "서명";
  const needsOption = options.length > 0;
  const ready = hasInk && name.trim().length > 0 && agree && !pending && (!needsOption || Boolean(chosen));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (needsOption && !chosen) {
      setError("승인할 안을 골라 주세요.");
      return;
    }
    const image = pad.current?.toPng();
    if (!image) {
      setError("서명을 그려 주세요.");
      return;
    }
    startTransition(async () => {
      const result = await signDocument(token, {
        expectedHash,
        name: name.trim(),
        title: title.trim(),
        agree,
        signature: image,
        optionId: chosen?.id ?? null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Refresh (signed state, audit block) once the signer closes this dialog.
      setDone(true);
    });
  };

  return (
    <>
      <button
        type="button"
        className="button button-primary docv-btn"
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        className="docv-dialog"
        aria-labelledby="docv-sign-title"
        onClose={() => {
          if (done) router.refresh();
        }}
      >
        {done ? (
          <div className="docv-sign-done">
            <h2 id="docv-sign-title">{chosen ? `${withRo(chosen.name)} ` : ""}{verb}을 마쳤어요</h2>
            <p>서명된 문서는 PDF로 내려받아 보관할 수 있어요.</p>
            <div className="docv-sign-actions">
              <a className="button button-primary docv-btn" href={`/d/${token}/pdf`} download>
                PDF 다운로드
              </a>
              <button type="button" className="button button-ghost docv-btn" onClick={() => dialog.current?.close()}>
                닫기
              </button>
            </div>
          </div>
        ) : (
          <form className="docv-sign" onSubmit={submit}>
            <div className="docv-sign-head">
              <h2 id="docv-sign-title">{label}</h2>
              <button
                type="button"
                className="docv-close"
                aria-label="닫기"
                onClick={() => dialog.current?.close()}
              >
                ×
              </button>
            </div>

            {needsOption && (
              <fieldset className="docv-field docv-pick">
                <legend>
                  승인할 안 <em>필수</em>
                </legend>
                {options.map((o) => (
                  <label key={o.id} className={`docv-pick-row${o.id === optionId ? " is-on" : ""}`}>
                    <input
                      type="radio"
                      name="docv-option"
                      value={o.id}
                      checked={o.id === optionId}
                      onChange={() => setOptionId(o.id)}
                    />
                    <span className="docv-pick-name">{o.name}</span>
                    <span className="docv-pick-total">{formatWon(o.total)}</span>
                  </label>
                ))}
              </fieldset>
            )}

            <label className="docv-field">
              <span>
                이름 <em>필수</em>
              </span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                required
                autoComplete="name"
              />
            </label>
            <label className="docv-field">
              <span>회사 / 직함</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={120}
                autoComplete="organization"
                placeholder="예: 테스트 고객사 대표"
              />
            </label>

            <div className="docv-field">
              <span>서명</span>
              <SignaturePad ref={pad} onChange={setHasInk} label="여기에 서명해 주세요" />
            </div>

            <label className="docv-agree">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>위 내용을 확인했고 전자서명에 동의합니다</span>
            </label>

            {error && (
              <p className="docv-error" role="alert">
                {error}
              </p>
            )}

            <button className="button button-primary docv-btn docv-submit" disabled={!ready}>
              {pending ? "저장 중…" : chosen ? `${withRo(chosen.name)} ${verb} 완료` : `${verb} 완료`}
            </button>
            <p className="docv-fine">
              서명 이미지, 서명 시각, 접속 IP와 브라우저 정보, 서명 시점의 문서 해시가 함께 기록돼요.
            </p>
          </form>
        )}
      </dialog>
    </>
  );
}
