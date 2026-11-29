import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, ObjectIcon, type IconName, type Tone } from "./icons";

export const input =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100";
export const label = "block text-sm font-medium text-stone-700 mb-1";
export const btn =
  "inline-flex items-center justify-center gap-2 rounded-md border border-indigo-700 bg-indigo-700 px-4 py-1.5 text-sm font-semibold text-white hover:bg-indigo-800 focus:outline-none focus:ring-2 focus:ring-indigo-300";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-md border border-stone-300 bg-white px-4 py-1.5 text-sm font-medium text-indigo-700 hover:bg-indigo-50";
export const th = "px-4 py-2.5 text-left text-xs font-semibold uppercase tracking-wide text-stone-500";
export const td = "px-4 py-3 text-sm text-stone-800";

/**
 * The white band at the top of a page: a coloured icon, an optional small label above the title
 * (e.g. "Member"), and the page's actions joined into one button group.
 */
export function PageHeader({
  title,
  eyebrow,
  icon,
  tone = "indigo",
  media,
  titleAction,
  subtitle,
  actions,
}: {
  title: string;
  eyebrow?: string;
  icon?: IconName;
  tone?: Tone;
  /** Shown instead of the icon, e.g. a member's photo. */
  media?: ReactNode;
  /** Sits right after the title, e.g. a menu to switch between list views. */
  titleAction?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-4 rounded-lg border border-stone-200 bg-white px-5 py-4 shadow-sm">
      <div className="flex min-w-0 items-center gap-3">
        {media ?? (icon && <ObjectIcon name={icon} tone={tone} size="lg" />)}
        <div className="min-w-0">
          {eyebrow && <div className="text-xs text-stone-500">{eyebrow}</div>}
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold leading-tight tracking-tight text-stone-900">{title}</h1>
            {titleAction}
          </div>
          {subtitle && <div className="mt-1 text-sm text-stone-500">{subtitle}</div>}
        </div>
      </div>
      {actions && (
        <div className="flex flex-wrap [&>*]:rounded-none [&>*+*]:-ml-px [&>*:first-child]:rounded-l-md [&>*:last-child]:rounded-r-md">
          {actions}
        </div>
      )}
    </div>
  );
}

/**
 * A white panel. With `icon`, its header shows a coloured icon, the title and an optional count,
 * e.g. "Bereavement cases (2)"; `footer` adds a centred link row such as "View all".
 */
export function Card({
  title,
  icon,
  tone = "indigo",
  count,
  children,
  actions,
  footer,
}: {
  title?: string;
  icon?: IconName;
  tone?: Tone;
  count?: number;
  children: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="rounded-lg border border-stone-200 bg-white shadow-sm">
      {title && (
        <div className="flex items-center justify-between gap-3 px-5 pb-1 pt-4">
          <h2 className="flex items-center gap-2.5 text-base font-semibold text-stone-900">
            {icon && <ObjectIcon name={icon} tone={tone} />}
            {title}
            {count !== undefined && <span className="font-normal text-stone-500">({count})</span>}
          </h2>
          {actions}
        </div>
      )}
      <div className="p-5">{children}</div>
      {footer && <div className="border-t border-stone-100 px-5 py-2.5 text-center text-sm">{footer}</div>}
    </section>
  );
}

/** A fold-away group inside a card, like "About" or "Get in Touch". */
export function Section({ title, children, open = true }: { title: string; children: ReactNode; open?: boolean }) {
  return (
    <details open={open} className="group mb-3 last:mb-0">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-md bg-stone-100 px-3 py-1.5 text-sm font-semibold text-stone-800 hover:bg-stone-200/70">
        <Icon name="chevron" className="h-4 w-4 -rotate-90 transition-transform group-open:rotate-0" />
        {title}
      </summary>
      <dl className="px-1 pt-1">{children}</dl>
    </details>
  );
}

/** One label/value line in a record's details, with an optional pencil link to edit it. */
export function Field({ label, children, editHref }: { label: string; children?: ReactNode; editHref?: string }) {
  return (
    <div className="group/field flex items-end justify-between gap-2 border-b border-stone-100 py-2">
      <div className="min-w-0">
        <dt className="text-xs text-stone-500">{label}</dt>
        <dd className="mt-0.5 break-words text-sm text-stone-900">{children || <span className="text-stone-400">—</span>}</dd>
      </div>
      {editHref && (
        <Link href={editHref} aria-label={`Edit ${label}`} className="text-stone-400 opacity-0 hover:text-indigo-700 group-hover/field:opacity-100">
          <Icon name="pencil" className="h-4 w-4" />
        </Link>
      )}
    </div>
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
    <div className="rounded-lg border border-stone-200 bg-white p-5 shadow-sm">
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

const AVATAR_SIZES = { sm: "h-8 w-8 text-xs", md: "h-10 w-10 text-sm", lg: "h-16 w-16 text-xl", xl: "h-24 w-24 text-3xl" };

/** A member's round photo, or their initials when they have none. */
export function Avatar({ name, src, size = "md" }: { name: string; src?: string | null; size?: keyof typeof AVATAR_SIZES }) {
  const box = `${AVATAR_SIZES[size]} shrink-0 rounded-full`;
  if (src) {
    // Served from our own authenticated route, so it isn't passed through Next's image optimiser.
    return <Image src={src} alt={name} width={96} height={96} unoptimized className={`${box} object-cover ring-1 ring-stone-200`} />;
  }
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("");
  return (
    <span aria-hidden className={`${box} inline-flex items-center justify-center bg-indigo-100 font-semibold uppercase text-indigo-800 ring-1 ring-indigo-200`}>
      {initials}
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
