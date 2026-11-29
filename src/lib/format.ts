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
