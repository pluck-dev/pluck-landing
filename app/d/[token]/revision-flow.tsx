"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RichEditor } from "@/components/documents/rich-editor";
import { decideRevisionAction, proposeRevisionAction } from "./actions";

/**
 * 계약서 문구 수정 on the public page: propose (Tiptap editor prefilled with the current or
 * the proposed wording), and answer the provider's proposal (동의 / 다시 제안 / 거절).
 */

export function RevisionEditorButton({
  token,
  expectedHash,
  initialBody,
  defaultName,
  replaces = null,
  label,
  primary = false,
}: {
  token: string;
  expectedHash: string;
  initialBody: string;
  defaultName: string;
  /** The pending proposal this one replaces. */
  replaces?: string | null;
  label: string;
  primary?: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState(initialBody);
  const [name, setName] = useState(defaultName);
  const [memo, setMemo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const show = () => {
    setBody(initialBody);
    setError(null);
    setOpen(true);
    dialog.current?.showModal();
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await proposeRevisionAction(token, { expectedHash, body, memo, name: name.trim(), replaces });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      dialog.current?.close();
      router.refresh();
    });
  };

  return (
    <>
      <button type="button" className={`button ${primary ? "button-primary" : "button-ghost"} docv-btn`} onClick={show}>
        {label}
      </button>
      <dialog ref={dialog} className="docv-dialog docv-dialog-wide" aria-labelledby="docv-rev-title" onClose={() => setOpen(false)}>
        <form className="docv-sign" onSubmit={submit}>
          <div className="docv-sign-head">
            <h2 id="docv-rev-title">{label}</h2>
            <button type="button" className="docv-close" aria-label="닫기" onClick={() => dialog.current?.close()}>
              ×
            </button>
          </div>
          <p className="docv-fine docv-rev-help">
            고칠 문장을 바로 고쳐 주세요. 보내면 플럭이 확인하고, 동의하면 계약서에 반영돼요. 금액·범위 변경은 메모로 알려 주세요.
          </p>
          {open && (
            <div className="docv-rev-editor">
              <RichEditor value={body} onChange={setBody} label="계약서 본문 수정" minHeight={320} testId="revision-body" articles />
            </div>
          )}
          <label className="docv-field">
            <span>
              메모 <em>선택</em>
            </span>
            <textarea
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder="예: 제4조 지급 기한을 14일로 바꾸고 싶어요"
            />
          </label>
          <label className="docv-field">
            <span>
              이름 <em>필수</em>
            </span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} required autoComplete="name" />
          </label>
          {error && (
            <p className="docv-error" role="alert">
              {error}
            </p>
          )}
          <button className="button button-primary docv-btn docv-submit" disabled={pending || !name.trim()}>
            {pending ? "보내는 중…" : "수정 요청 보내기"}
          </button>
        </form>
      </dialog>
    </>
  );
}

/** The provider proposed new wording: 동의 (applies it), 다시 수정 제안, 거절 (with a memo). */
export function RevisionAnswer({
  token,
  revisionId,
  expectedHash,
  proposedBody,
  defaultName,
}: {
  token: string;
  revisionId: string;
  expectedHash: string;
  proposedBody: string;
  defaultName: string;
}) {
  const router = useRouter();
  const [rejecting, setRejecting] = useState(false);
  const [memo, setMemo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const decide = (decision: "accept" | "reject") =>
    startTransition(async () => {
      setError(null);
      const result = await decideRevisionAction(token, { revisionId, decision, memo: decision === "reject" ? memo : "" });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      router.refresh();
    });

  return (
    <div className="docv-rev-answer">
      {rejecting ? (
        <div className="docv-rev-reject">
          <label className="docv-field">
            <span>
              거절 이유 <em>선택</em>
            </span>
            <textarea value={memo} onChange={(e) => setMemo(e.target.value)} maxLength={1000} rows={3} autoFocus />
          </label>
          <div className="docv-sign-actions">
            <button type="button" className="button button-primary docv-btn" disabled={pending} onClick={() => decide("reject")}>
              {pending ? "보내는 중…" : "거절 보내기"}
            </button>
            <button type="button" className="button button-ghost docv-btn" disabled={pending} onClick={() => setRejecting(false)}>
              돌아가기
            </button>
          </div>
        </div>
      ) : (
        <div className="docv-sign-actions">
          <button
            type="button"
            className="button button-primary docv-btn"
            disabled={pending}
            onClick={() => {
              if (window.confirm("이 문구로 계약서를 바꿀까요? 동의하면 바로 반영돼요.")) decide("accept");
            }}
          >
            {pending ? "반영 중…" : "확인(동의)"}
          </button>
          <RevisionEditorButton
            token={token}
            expectedHash={expectedHash}
            initialBody={proposedBody}
            defaultName={defaultName}
            replaces={revisionId}
            label="다시 수정 제안"
          />
          <button type="button" className="button button-ghost docv-btn" disabled={pending} onClick={() => setRejecting(true)}>
            거절
          </button>
        </div>
      )}
      {error && (
        <p className="docv-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** My own pending request: cancel it. */
export function RevisionWithdraw({ token, revisionId }: { token: string; revisionId: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div className="docv-rev-answer">
      <div className="docv-sign-actions">
        <button
          type="button"
          className="button button-ghost docv-btn"
          disabled={pending}
          onClick={() => {
            if (!window.confirm("보낸 수정 요청을 취소할까요?")) return;
            startTransition(async () => {
              setError(null);
              const result = await decideRevisionAction(token, { revisionId, decision: "withdraw", memo: "" });
              if (!result.ok) setError(result.error);
              else router.refresh();
            });
          }}
        >
          {pending ? "취소 중…" : "요청 취소"}
        </button>
      </div>
      {error && (
        <p className="docv-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
