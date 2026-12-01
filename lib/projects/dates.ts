/**
 * Date rules for the project hub. Pure and client-safe (used by the contract sync on the
 * server and by the admin screens). Dates are KST calendar days as "YYYY-MM-DD".
 */

const DAY = 86_400_000;

function parts(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return { y, m, d };
}

const iso = (y: number, m: number, d: number) =>
  `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

const lastDayOf = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

export function addDaysIso(date: string, days: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Last day of an "N개월" period that starts on `start` (민법 제160조): it ends the day before
 * the same day N months later; when that month has no such day, on that month's last day.
 * 2026-01-10 + 3 → 2026-04-09, 2026-11-30 + 3 → 2027-02-28.
 */
export function periodEnd(start: string, months: number) {
  const { y, m, d } = parts(start);
  const total = m - 1 + months;
  const ty = y + Math.floor(total / 12);
  const tm = (total % 12) + 1;
  const last = lastDayOf(ty, tm);
  if (d > last) return iso(ty, tm, last);
  return addDaysIso(iso(ty, tm, d), -1);
}

/** 하자보수 종료일: from 검수 완료일, else the due date. null without either. */
export function warrantyUntil(
  p: { accepted_on?: string | null; due_date?: string | null },
  months: number | null | undefined,
) {
  const base = p.accepted_on || p.due_date;
  if (!base || months == null || months <= 0) return null;
  return periodEnd(base, months);
}

/** Calendar days from today to date (negative = past). */
export function daysUntil(date: string, today: string) {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY);
}

/** D-12 / D-day / D+3 */
export function ddayLabel(date: string, today: string) {
  const n = daysUntil(date, today);
  return n === 0 ? "D-day" : n > 0 ? `D-${n}` : `D+${-n}`;
}

/** Warn this many days ahead for renewals and the end of 하자보수. */
export const WARN_DAYS = 30;
