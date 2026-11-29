import Link from "next/link";
import type { ReactNode } from "react";

export const input =
  "w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
export const label = "block text-sm font-medium text-stone-700 mb-1";
export const btn =
  "inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-300";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50";
export const th = "px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-stone-500";
export const td = "px-4 py-3 text-sm text-stone-800";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-stone-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-stone-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ title, children, actions }: { title?: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <section className="rounded-xl border border-stone-200 bg-white shadow-sm">
      {title && (
        <div className="flex items-center justify-between border-b border-stone-100 px-5 py-3">
          <h2 className="font-semibold text-stone-900">{title}</h2>
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({ label, value, hint, tone = "default" }: {
  label: string;
  value: string;
  hint?: ReactNode;
  tone?: "default" | "good" | "bad";
}) {
  const color = tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-rose-700" : "text-stone-900";
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
      <div className="text-xs font-semibold uppercase tracking-wide text-stone-500">{label}</div>
      <div className={`mt-2 text-2xl font-bold tabular-nums ${color}`}>{value}</div>
      {hint && <div className="mt-1 text-xs text-stone-500">{hint}</div>}
    </div>
  );
}

export function Flash({ error, saved }: { error?: string | string[]; saved?: string | string[] }) {
  if (error)
    return (
      <div className="mb-5 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
    );
  if (saved)
    return (
      <div className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
        {saved}
      </div>
    );
  return null;
}

const STATUS_STYLES = {
  active: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  inactive: "bg-stone-100 text-stone-600 ring-stone-200",
  deceased: "bg-violet-50 text-violet-700 ring-violet-200",
};

export function StatusBadge({ status }: { status: keyof typeof STATUS_STYLES }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${STATUS_STYLES[status]}`}>
      {status}
    </span>
  );
}

const CASE_STATUS = {
  pending: { text: "Waiting for approval", style: "bg-amber-50 text-amber-800 ring-amber-200" },
  approved: { text: "Approved", style: "bg-indigo-50 text-indigo-700 ring-indigo-200" },
  paid: { text: "Paid", style: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  rejected: { text: "Not approved", style: "bg-stone-100 text-stone-600 ring-stone-200" },
};

export function CaseStatusBadge({ status }: { status: keyof typeof CASE_STATUS }) {
  const { text, style } = CASE_STATUS[status];
  return <span className={`inline-flex whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${style}`}>{text}</span>;
}

export function Empty({ children, href, cta }: { children: ReactNode; href?: string; cta?: string }) {
  return (
    <div className="rounded-lg border border-dashed border-stone-300 px-6 py-10 text-center text-sm text-stone-500">
      <p>{children}</p>
      {href && cta && (
        <Link href={href} className={`${btn} mt-4`}>
          {cta}
        </Link>
      )}
    </div>
  );
}

export function Table({ head, children }: { head: ReactNode; children: ReactNode }) {
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="min-w-full divide-y divide-stone-100">
        <thead className="bg-stone-50">{head}</thead>
        <tbody className="divide-y divide-stone-100">{children}</tbody>
      </table>
    </div>
  );
}

/** A plain link to a CSV download (not a page, so not a <Link>). */
export function ExportLink({ kind, children }: { kind: string; children: ReactNode }) {
  return (
    <a href={`/api/export/${kind}`} download className={btnGhost}>
      {children}
    </a>
  );
}
