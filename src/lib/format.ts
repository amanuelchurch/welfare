export const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function money(amount: number, currency = "") {
  const n = Math.abs(amount).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const sign = amount < -0.004 ? "-" : "";
  return currency ? `${sign}${currency} ${n}` : sign + n;
}

/** A Date as YYYY-MM-DD on the server's calendar (the same day `today()` uses). */
export function dayOf(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function today() {
  return dayOf(new Date());
}

export function currentPeriod() {
  return today().slice(0, 7);
}

export function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** "2026-03" -> "Mar 2026" */
export function periodLabel(period: string) {
  const [y, m] = period.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
}

/** Add `n` months to a YYYY-MM period. */
export function addMonths(period: string, n: number) {
  const [y, m] = period.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** "2026-03-14" -> "14 Mar 2026" */
export function dateLabel(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function str(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export function num(form: FormData, key: string) {
  const n = Number(str(form, key));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

/** A YYYY-MM-DD date from the form, or null when left empty. */
export function optDate(form: FormData, key: string) {
  const v = str(form, key);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

/** Whole years from a YYYY-MM-DD date until today. */
export function yearsSince(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const [ty, tm, td] = today().split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}

/** "Choir, youth,  Ushers" -> ["Choir", "Youth", "Ushers"], without duplicates. */
export function parseTags(text: string) {
  const tags = text.split(",").map((t) => t.trim().replace(/\s+/g, " ")).filter(Boolean);
  const seen = new Set<string>();
  return tags
    .map((t) => t[0].toUpperCase() + t.slice(1))
    .filter((t) => !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
}

/**
 * Days from today until the next yearly return of a YYYY-MM-DD date (0 = today), e.g. a birthday.
 * A 29 February date comes back on 28 February in other years.
 */
export function daysUntilNext(date: string) {
  const [, m, d] = date.split("-").map(Number);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  for (const y of [now.getFullYear(), now.getFullYear() + 1]) {
    const day = m === 2 && d === 29 && new Date(y, 1, 29).getMonth() !== 1 ? 28 : d;
    const next = new Date(y, m - 1, day);
    if (next >= start) return Math.round((next.getTime() - start.getTime()) / 86_400_000);
  }
  return 365;
}
