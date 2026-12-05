import Link from "next/link";
import { sql, type Member } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { currentPeriod, dateLabel, money, periodLabel } from "@/lib/format";
import { photoPath } from "@/lib/photos";
import { allTags } from "@/lib/church";
import { Icon } from "@/components/icons";
import { Menu } from "@/components/nav";
import { PrintButton } from "@/components/print-button";
import { Avatar, btn, btnGhost, ExportLink, Flash, input, label, PageHeader, StatusBadge } from "@/components/ui";

type Row = Member & { paid_this_month: number; total_paid: number; photo_v: number | null; cell_name: string | null };

const STATUSES = ["active", "inactive", "deceased", "all"] as const;
const PAY = ["", "paid", "unpaid"] as const;
const GENDERS = ["", "Male", "Female"] as const;
const WELFARE = ["", "yes", "no"] as const;

// Sortable columns: the URL key, its heading and the column it sorts by (built fresh for each query).
const COLUMNS = {
  name: { heading: "Name", by: () => sql`lower(full_name)` },
  no: { heading: "Member no.", by: () => sql`member_no` },
  phone: { heading: "Phone", by: () => sql`phone` },
  cell: { heading: "Cell group", by: () => sql`lower(cell_name)` },
  monthly: { heading: "Monthly", by: () => sql`monthly_dues` },
  month: { heading: "", by: () => sql`paid_this_month` }, // heading is the current month
  total: { heading: "Total paid", by: () => sql`total_paid` },
  joined: { heading: "Joined", by: () => sql`join_date` },
  status: { heading: "Status", by: () => sql`status` },
};
type SortKey = keyof typeof COLUMNS;

const VIEWS = [
  { name: "Active members", status: "active", pay: "", welfare: "" },
  { name: "Welfare scheme members", status: "active", pay: "", welfare: "yes" },
  { name: "Not paid this month", status: "active", pay: "unpaid", welfare: "" },
  { name: "Church only (not in welfare)", status: "active", pay: "", welfare: "no" },
  { name: "Inactive members", status: "inactive", pay: "", welfare: "" },
  { name: "Deceased members", status: "deceased", pay: "", welfare: "" },
  { name: "All members", status: "all", pay: "", welfare: "" },
] as const;

/** The value if it's one of the options (a missing value counts as ""), otherwise the fallback. */
const pick = <T extends readonly string[]>(options: T, value: string | undefined, fallback: T[number]): T[number] =>
  (options as readonly string[]).includes(value ?? "") ? (value ?? "") : fallback;

export default async function MembersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  await requireUser();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const status = pick(STATUSES, sp.status, "active");
  const pay = pick(PAY, sp.pay, "");
  const gender = pick(GENDERS, sp.gender, "");
  const welfare = pick(WELFARE, sp.welfare, "");
  const cellGroup = sp.cell === "none" || /^\d+$/.test(sp.cell ?? "") ? sp.cell! : "";
  const tag = (sp.tag ?? "").trim();
  const sort: SortKey = sp.sort && sp.sort in COLUMNS ? (sp.sort as SortKey) : "name";
  const dir = sp.dir === "desc" ? "desc" : "asc";
  const showFilters = sp.filters === "1";

  const { currency } = await getSettings();
  const period = currentPeriod();
  const search = `%${q}%`;

  const [rows, [{ n: pendingSignups }], groups, tags] = await Promise.all([
    sql<Row[]>`
      SELECT * FROM (
        SELECT m.*,
          COALESCE((SELECT SUM(amount) FROM payments p WHERE p.member_id = m.id AND p.period = ${period}), 0) AS paid_this_month,
          COALESCE((SELECT SUM(amount) FROM payments p WHERE p.member_id = m.id), 0) AS total_paid,
          (SELECT extract(epoch FROM updated_at)::int FROM member_photos ph WHERE ph.member_id = m.id) AS photo_v,
          (SELECT name FROM cell_groups g WHERE g.id = m.cell_group_id) AS cell_name
        FROM members m
      ) t
      WHERE true
        ${status !== "all" ? sql`AND status = ${status}` : sql``}
        ${gender ? sql`AND gender = ${gender}` : sql``}
        ${welfare ? sql`AND in_welfare = ${welfare === "yes"}` : sql``}
        ${cellGroup === "none" ? sql`AND cell_group_id IS NULL` : cellGroup ? sql`AND cell_group_id = ${Number(cellGroup)}` : sql``}
        ${tag ? sql`AND EXISTS (SELECT 1 FROM unnest(tags) t WHERE lower(t) = lower(${tag}))` : sql``}
        ${q ? sql`AND (full_name ILIKE ${search} OR member_no ILIKE ${search} OR phone ILIKE ${search} OR email ILIKE ${search})` : sql``}
        ${pay === "paid" ? sql`AND monthly_dues > 0 AND paid_this_month >= monthly_dues` : sql``}
        ${pay === "unpaid"
          ? sql`AND status = 'active' AND monthly_dues > 0 AND substr(join_date, 1, 7) <= ${period}
                AND paid_this_month < monthly_dues`
          : sql``}
      ORDER BY ${COLUMNS[sort].by()} ${dir === "desc" ? sql`DESC` : sql`ASC`} NULLS LAST, lower(full_name)`,
    sql<{ n: number }[]>`
      SELECT (SELECT COUNT(*) FROM signups)::int
        + (SELECT COUNT(*) FROM members WHERE welfare_requested_at IS NOT NULL AND NOT in_welfare)::int AS n`,
    sql<{ id: number; name: string }[]>`SELECT id, name FROM cell_groups ORDER BY lower(name)`,
    allTags(),
  ]);

  // Links keep the current search, filters and sort unless told otherwise.
  const current = { q, status, pay, gender, welfare, cell: cellGroup, tag, sort, dir, filters: showFilters ? "1" : "" };
  const href = (changes: Partial<typeof current>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...current, ...changes })) if (v) params.set(k, v);
    return `/members?${params}`;
  };

  const view = VIEWS.find((v) => v.status === status && v.pay === pay && v.welfare === welfare && !gender && !cellGroup && !tag);
  const title = view?.name ?? "Members";
  const activeFilters = [
    status !== "all" && `Status: ${status[0].toUpperCase()}${status.slice(1)}`,
    pay && `This month: ${pay === "paid" ? "Paid" : "Not paid"}`,
    gender && `Gender: ${gender}`,
    welfare && `Welfare scheme: ${welfare === "yes" ? "Member" : "Not a member"}`,
    cellGroup && `Cell group: ${cellGroup === "none" ? "None" : (groups.find((g) => g.id === Number(cellGroup))?.name ?? "?")}`,
    tag && `Tag: ${tag}`,
  ].filter(Boolean) as string[];
  const heading = (key: SortKey) => (key === "month" ? periodLabel(period) : COLUMNS[key].heading);

  const iconBtn = "inline-flex h-8 w-8 items-center justify-center rounded-md border";
  const iconIdle = "border-stone-300 bg-white text-stone-600 hover:bg-indigo-50 hover:text-indigo-700";
  const iconOn = "border-indigo-600 bg-indigo-600 text-white hover:bg-indigo-700";
  const headCell = "border-b border-r border-stone-200 px-3 py-2 text-left text-xs font-semibold text-stone-600 last:border-r-0";
  const cell = "border-b border-stone-100 px-3 py-2 text-sm text-stone-800";

  return (
    <>
      <PageHeader
        icon="members"
        tone="indigo"
        eyebrow="Members"
        title={title}
        titleAction={
          <Menu
            label="Choose a list view"
            align="left"
            className="flex h-7 w-7 items-center justify-center rounded-full text-stone-500 hover:bg-stone-100 hover:text-indigo-700"
            button={<Icon name="chevron" className="h-5 w-5" />}
          >
            <div className="px-4 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-wide text-stone-400">List views</div>
            {VIEWS.map((v) => (
              <Link
                key={v.name}
                href={href({ status: v.status, pay: v.pay, welfare: v.welfare, gender: "", cell: "", tag: "" })}
                className={`block px-4 py-2 hover:bg-indigo-50 ${v === view ? "font-semibold text-indigo-800" : "text-stone-700"}`}
              >
                {v.name}
              </Link>
            ))}
          </Menu>
        }
        subtitle={
          <>
            {rows.length} {rows.length === 1 ? "item" : "items"} · Sorted by {heading(sort)}
            {dir === "desc" && " (descending)"}
            {!view && activeFilters.length > 0 && ` · Filtered by ${activeFilters.join(", ")}`}
          </>
        }
        actions={
          <>
            <Link href="/members/new" className={btnGhost}>New</Link>
            {pendingSignups > 0 && (
              <Link href="/members/signups" className={btnGhost}>
                Waiting for approval <span className="rounded-full bg-amber-100 px-1.5 text-xs font-semibold text-amber-800">{pendingSignups}</span>
              </Link>
            )}
            <ExportLink kind="members">Export CSV</ExportLink>
            <PrintButton className={btnGhost} label="Printable view" />
          </>
        }
      />
      <Flash saved={sp.saved} />

      <div className={`grid items-start gap-4 ${showFilters ? "lg:grid-cols-[1fr_18rem]" : ""}`}>
        <section className="overflow-hidden rounded-lg border border-stone-200 bg-white shadow-sm">
          <div className="no-print flex flex-wrap items-center justify-end gap-2 border-b border-stone-200 px-3 py-2.5">
            <form action="/members" className="relative w-full sm:w-64">
              {Object.entries(current).map(([k, v]) => k !== "q" && v && <input key={k} type="hidden" name={k} value={v} />)}
              <Icon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
              <input name="q" defaultValue={q} placeholder="Search this list…" className={`${input} py-1.5 pl-8`} />
            </form>
            <Link href={href({})} aria-label="Refresh" title="Refresh" className={`${iconBtn} ${iconIdle}`}>
              <Icon name="refresh" className="h-4 w-4" />
            </Link>
            <Link
              href={href({ filters: showFilters ? "" : "1" })}
              aria-label={showFilters ? "Hide filters" : "Show filters"}
              title="Filters"
              className={`${iconBtn} ${showFilters || !view ? iconOn : iconIdle}`}
            >
              <Icon name="filter" className="h-4 w-4" />
            </Link>
          </div>

          {rows.length === 0 ? (
            <div className="px-6 py-14 text-center text-sm text-stone-500">
              No members match.{" "}
              {(q || activeFilters.length > 0) && (
                <Link href={href({ q: "", status: "all", pay: "", gender: "", welfare: "", cell: "", tag: "" })} className="text-indigo-700 hover:underline">
                  Clear search and filters
                </Link>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <thead className="bg-stone-50">
                  <tr>
                    <th className={`${headCell} w-10`}><span className="sr-only">Row</span></th>
                    {(Object.keys(COLUMNS) as SortKey[]).map((key) => {
                      const active = sort === key;
                      const numeric = key === "monthly" || key === "total";
                      return (
                        <th key={key} className={`${headCell} ${numeric ? "text-right" : ""}`} aria-sort={active ? (dir === "asc" ? "ascending" : "descending") : undefined}>
                          <Link
                            href={href({ sort: key, dir: active && dir === "asc" ? "desc" : "asc" })}
                            className={`group inline-flex items-center gap-1 whitespace-nowrap hover:text-indigo-700 ${active ? "text-stone-900" : ""}`}
                          >
                            {heading(key)}
                            <span className={active ? "" : "opacity-0 group-hover:opacity-40"}>{active && dir === "desc" ? "↓" : "↑"}</span>
                          </Link>
                        </th>
                      );
                    })}
                    <th className={`${headCell} no-print w-10`}><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m, i) => {
                    const due = m.in_welfare && m.status === "active" && m.monthly_dues > 0 && m.join_date.slice(0, 7) <= period;
                    const paid = m.paid_this_month >= m.monthly_dues;
                    return (
                      <tr key={m.id} className="hover:bg-indigo-50/40">
                        <td className={`${cell} text-right text-xs text-stone-400`}>{i + 1}</td>
                        <td className={cell}>
                          <div className="flex items-center gap-2.5">
                            <Avatar name={m.full_name} src={m.photo_v ? photoPath(m.portal_token, m.photo_v) : null} size="sm" />
                            <Link href={`/members/${m.id}`} className="whitespace-nowrap font-medium text-indigo-700 hover:underline">
                              {m.full_name}
                            </Link>
                          </div>
                        </td>
                        <td className={`${cell} whitespace-nowrap`}>{m.member_no ?? ""}</td>
                        <td className={`${cell} whitespace-nowrap`}>
                          {m.phone && <a href={`tel:${m.phone}`} className="text-indigo-700 hover:underline">{m.phone}</a>}
                        </td>
                        <td className={`${cell} whitespace-nowrap`}>
                          {m.cell_group_id && (
                            <Link href={`/groups/${m.cell_group_id}`} className="text-indigo-700 hover:underline">{m.cell_name}</Link>
                          )}
                        </td>
                        <td className={`${cell} whitespace-nowrap text-right tabular-nums`}>
                          {m.in_welfare ? money(m.monthly_dues, currency) : <span className="text-xs text-stone-400">Not in scheme</span>}
                        </td>
                        <td className={cell}>
                          {!due ? (
                            <span className="text-stone-400">—</span>
                          ) : paid ? (
                            <span className="font-medium text-emerald-700">Paid</span>
                          ) : m.paid_this_month > 0 ? (
                            <span className="font-medium text-amber-700">Partial</span>
                          ) : (
                            <span className="font-medium text-rose-700">Unpaid</span>
                          )}
                        </td>
                        <td className={`${cell} whitespace-nowrap text-right tabular-nums`}>{money(m.total_paid, currency)}</td>
                        <td className={`${cell} whitespace-nowrap`}>{dateLabel(m.join_date)}</td>
                        <td className={cell}><StatusBadge status={m.status} /></td>
                        <td className={`${cell} no-print`}>
                          <Menu
                            label={`Actions for ${m.full_name}`}
                            className="flex h-6 w-6 items-center justify-center rounded-full border border-stone-300 text-stone-500 hover:border-indigo-600 hover:text-indigo-700"
                            button={<Icon name="chevron" className="h-4 w-4" />}
                          >
                            <Link href={`/members/${m.id}`} className="block px-4 py-2 text-stone-700 hover:bg-indigo-50">View</Link>
                            <Link href={`/members/${m.id}/edit`} className="block px-4 py-2 text-stone-700 hover:bg-indigo-50">Edit</Link>
                            {m.in_welfare && (
                              <Link href={`/bereavements/new?member=${m.id}`} className="block px-4 py-2 text-stone-700 hover:bg-indigo-50">Record bereavement</Link>
                            )}
                          </Menu>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {showFilters && (
          <aside className="no-print rounded-lg border border-stone-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-stone-200 px-4 py-3">
              <h2 className="text-base font-semibold">Filters</h2>
              <Link href={href({ filters: "" })} aria-label="Close filters" className="text-stone-500 hover:text-stone-800">
                <Icon name="close" className="h-5 w-5" />
              </Link>
            </div>
            <form action="/members" className="space-y-4 p-4">
              {(["q", "sort", "dir"] as const).map((k) => current[k] && <input key={k} type="hidden" name={k} value={current[k]} />)}
              <input type="hidden" name="filters" value="1" />
              {activeFilters.length > 0 && (
                <ul className="space-y-1.5">
                  {activeFilters.map((f) => (
                    <li key={f} className="rounded-md border border-stone-200 bg-stone-50 px-3 py-2 text-xs text-stone-700">{f}</li>
                  ))}
                </ul>
              )}
              <div>
                <label className={label}>Status</label>
                <select name="status" defaultValue={status} className={input}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="deceased">Deceased</option>
                  <option value="all">Any status</option>
                </select>
              </div>
              <div>
                <label className={label}>{periodLabel(period)} contribution</label>
                <select name="pay" defaultValue={pay} className={input}>
                  <option value="">Any</option>
                  <option value="paid">Paid in full</option>
                  <option value="unpaid">Not paid (or partly paid)</option>
                </select>
              </div>
              <div>
                <label className={label}>Gender</label>
                <select name="gender" defaultValue={gender} className={input}>
                  <option value="">Any</option>
                  <option>Male</option>
                  <option>Female</option>
                </select>
              </div>
              <div>
                <label className={label}>Welfare scheme</label>
                <select name="welfare" defaultValue={welfare} className={input}>
                  <option value="">Any</option>
                  <option value="yes">Members of the scheme</option>
                  <option value="no">Not in the scheme</option>
                </select>
              </div>
              <div>
                <label className={label}>Home cell group</label>
                <select name="cell" defaultValue={cellGroup} className={input}>
                  <option value="">Any</option>
                  <option value="none">Not in a cell group</option>
                  {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>
              <div>
                <label className={label}>Ministry or tag</label>
                <select name="tag" defaultValue={tag} className={input}>
                  <option value="">Any</option>
                  {tags.map((t) => <option key={t}>{t}</option>)}
                </select>
              </div>
              <div className="flex items-center justify-between pt-1">
                <Link href={href({ status: "all", pay: "", gender: "", welfare: "", cell: "", tag: "" })} className="text-sm text-indigo-700 hover:underline">
                  Remove all
                </Link>
                <button className={btn}>Apply</button>
              </div>
            </form>
          </aside>
        )}
      </div>
    </>
  );
}
