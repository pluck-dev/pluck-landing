"use client";

import { useActionState } from "react";
import { unlockDocument, type UnlockState } from "./actions";

/**
 * 열람 비밀번호 gate. Rendered instead of the document until the visitor has the gate
 * cookie, so nothing about the document (title, client, amount) is in this HTML.
 */
export function DocumentGate({ token }: { token: string }) {
  const [state, action, pending] = useActionState<UnlockState, FormData>(unlockDocument.bind(null, token), {
    error: null,
  });
  return (
    <main className="docv">
      <form className="docv-empty docv-gate" action={action}>
        <span className="docv-brand">PLUCK</span>
        <label htmlFor="docv-code">문서 열람 비밀번호를 입력해 주세요 (8자리 숫자)</label>
        <input
          id="docv-code"
          name="code"
          className="docv-gate-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]{8}"
          maxLength={8}
          minLength={8}
          required
          placeholder="YYYYMMDD"
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "docv-code-error" : undefined}
          autoFocus
        />
        {state.error && (
          <p id="docv-code-error" className="docv-gate-error" role="alert">
            {state.error}
          </p>
        )}
        <button type="submit" className="button button-primary docv-btn docv-gate-btn" disabled={pending}>
          {pending ? "확인 중…" : "문서 열기"}
        </button>
      </form>
    </main>
  );
}
