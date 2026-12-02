"use client";

import { useActionState } from "react";
import { unlockDocument, type UnlockState } from "./actions";

/**
 * 열람 비밀번호 gate. Rendered instead of the document until the visitor has the gate
 * cookie, so nothing about the document (title, client, amount) is in this HTML.
 */
export function DocumentGate({ token, mode = "date" }: { token: string; mode?: "business" | "contract" | "date" }) {
  const business = mode === "business";
  const contract = mode === "contract";
  const [state, action, pending] = useActionState<UnlockState, FormData>(unlockDocument.bind(null, token), {
    error: null,
  });
  return (
    <main className="docv">
      <form className="docv-empty docv-gate" action={action}>
        <span className="docv-brand">PLUCK</span>
        <label htmlFor="docv-code">
          {business
            ? "받는 회사의 사업자등록번호 10자리를 입력해 주세요"
            : contract
              ? "사업자등록번호 앞 3자리와 연락처 끝 4자리를 이어서 입력해 주세요 (7자리 숫자)"
              : "문서 열람 비밀번호를 입력해 주세요 (8자리 숫자)"}
        </label>
        <input
          id="docv-code"
          name="code"
          className="docv-gate-input"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          pattern={business ? undefined : contract ? "[0-9]{7}" : "[0-9]{8}"}
          maxLength={business ? 14 : contract ? 7 : 8}
          minLength={business ? 10 : contract ? 7 : 8}
          required
          placeholder={business ? "000-00-00000" : contract ? "예: 1231234" : "YYYYMMDD"}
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
