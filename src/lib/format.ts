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

/** Add `n` days to a YYYY-MM-DD date. */
export function addDays(date: string, n: number) {
  const [y, m, d] = date.split("-").map(Number);
  return dayOf(new Date(y, m - 1, d + n));
}

/** "Sun 14 Mar" — a short date for schedules. */
export function shortDate(date: string) {
  const [y, m, d] = date.split("-").map(Number);
  const weekday = new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "short" });
  return `${weekday} ${d} ${MONTHS[m - 1]}`;
}

/** "09:00–11:30", "from 09:00", or "" when no time is set. */
export function timeRange(start: string | null, end: string | null) {
  if (start && end) return `${start}–${end}`;
  if (start) return `from ${start}`;
  return end ? `until ${end}` : "";
}

/** "14 Mar 2026", or "14 Mar – 16 Mar 2026" for an event over several days. */
export function dateRange(start: string, end: string) {
  if (start === end) return dateLabel(start);
  return start.slice(0, 4) === end.slice(0, 4)
    ? `${dateLabel(start).slice(0, -5)} – ${dateLabel(end)}`
    : `${dateLabel(start)} – ${dateLabel(end)}`;
}

/** An HH:MM time from the form, or null when left empty. */
export function optTime(form: FormData, key: string) {
  const v = str(form, key);
  return /^\d{2}:\d{2}$/.test(v) ? v : null;
}
