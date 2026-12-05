import Link from "next/link";
import { after } from "next/server";
import { sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { addDays, currentPeriod, dateLabel, daysUntilNext, money, MONTHS, periodLabel, shortDate, today, yearsSince } from "@/lib/format";
import { runMessaging } from "@/lib/messaging";
import { btn, btnGhost, Card, Empty, PageHeader, Stat, Table, td, th } from "@/components/ui";

export default async function Dashboard() {
  await requireUser();
  // Opening the dashboard also sends the day's follow-ups and any scheduled messages that are due,
  // so they go out even without the cron job.
  after(runMessaging);
  const { currency } = await getSettings();
  const period = currentPeriod();
  const now = today();
  const week = addDays(now, 7);

  const [[totals], members, recentPayments, recentExpenses, [{ n: pendingReports }], [church], dated, [pending], comingUp, [serving]] = await Promise.all([
    sql<{ expected: number; collected: number; unpaid: number; income: number; spent: number; spent_this_month: number }[]>`
      SELECT
        (SELECT COALESCE(SUM(monthly_dues), 0) FROM members
           WHERE status = 'active' AND substr(join_date, 1, 7) <= ${period}) AS expected,
        (SELECT COALESCE(SUM(amount), 0) FROM payments WHERE period = ${period}) AS collected,
        (SELECT COUNT(*)::int FROM members m WHERE m.status = 'active' AND m.monthly_dues > 0
           AND substr(m.join_date, 1, 7) <= ${period}
           AND COALESCE((SELECT SUM(amount) FROM payments p WHERE p.member_id = m.id AND p.period = ${period}), 0)
               < m.monthly_dues) AS unpaid,
        (SELECT COALESCE(SUM(amount), 0) FROM payments) AS income,
        (SELECT COALESCE(SUM(amount), 0) FROM expenses) AS spent,
        (SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE substr(spent_on, 1, 7) = ${period}) AS spent_this_month`,
    sql<{ status: string; n: number }[]>`SELECT status, COUNT(*)::int AS n FROM members GROUP BY status`,
    sql<{ id: number; amount: number; period: string; paid_on: string; full_name: string; member_id: number }[]>`
      SELECT p.id, p.amount, p.period, p.paid_on, m.full_name, m.id AS member_id
      FROM payments p JOIN members m ON m.id = p.member_id ORDER BY p.id DESC LIMIT 6`,
    sql<{ id: number; expense_type: string; amount: number; spent_on: string; full_name: string | null }[]>`
      SELECT e.id, e.expense_type, e.amount, e.spent_on, m.full_name
      FROM expenses e LEFT JOIN members m ON m.id = e.member_id ORDER BY e.spent_on DESC, e.id DESC LIMIT 6`,
    sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM bereavements WHERE status = 'pending'`,
    sql<{ welfare: number; groups: number; no_group: number }[]>`
      SELECT
        (SELECT COUNT(*)::int FROM members WHERE status = 'active' AND in_welfare) AS welfare,
        (SELECT COUNT(*)::int FROM cell_groups) AS groups,
        (SELECT COUNT(*)::int FROM members WHERE status = 'active' AND cell_group_id IS NULL) AS no_group`,
    sql<{ id: number; full_name: string; date_of_birth: string | null; wedding_date: string | null }[]>`
      SELECT id, full_name, date_of_birth, wedding_date FROM members
      WHERE status = 'active' AND (date_of_birth IS NOT NULL OR wedding_date IS NOT NULL)`,
    sql<{ signups: number; enrolments: number; by_hand: number }[]>`
      SELECT (SELECT COUNT(*)::int FROM signups) AS signups,
        (SELECT COUNT(*)::int FROM members WHERE welfare_requested_at IS NOT NULL AND NOT in_welfare) AS enrolments,
        (SELECT COUNT(*)::int FROM messages WHERE status = 'manual') AS by_hand`,
    sql<{ id: number; title: string; starts_on: string; start_time: string | null; registered: number }[]>`
      SELECT e.id, e.title, e.starts_on, e.start_time,
        COALESCE((SELECT SUM(people) FROM event_registrations r WHERE r.event_id = e.id), 0)::int AS registered
      FROM events e WHERE e.ends_on >= ${now} AND e.starts_on <= ${addDays(now, 30)}
      ORDER BY e.starts_on, e.start_time NULLS FIRST LIMIT 6`,
    sql<{ week: number; unmarked: number }[]>`
      SELECT COUNT(*) FILTER (WHERE serves_on BETWEEN ${now} AND ${week})::int AS week,
        COUNT(*) FILTER (WHERE serves_on < ${now} AND status = 'scheduled')::int AS unmarked
      FROM volunteer_shifts WHERE serves_on >= ${addDays(now, -60)}`,
  ]);
  // Birthdays and wedding anniversaries in the next 30 days, soonest first.
  const upcoming = dated
    .flatMap((m) => [
      m.date_of_birth && { ...m, kind: "Birthday", date: m.date_of_birth },
      m.wedding_date && { ...m, kind: "Anniversary", date: m.wedding_date },
    ])
    .filter((e) => !!e)
    .map((e) => ({ ...e, days: daysUntilNext(e.date) }))
    .filter((e) => e.days <= 30)
    .sort((a, b) => a.days - b.days || a.full_name.localeCompare(b.full_name));
  const count = (s: string) => members.find((m) => m.status === s)?.n ?? 0;
  const { expected, collected, unpaid, income, spent, spent_this_month: spentThisMonth } = totals;

  return (
    <>
      <PageHeader icon="home" tone="sky"
        title="Dashboard"
        subtitle={`Overview for ${periodLabel(period)}`}
        actions={
          <>
            <Link href="/members/new" className={btnGhost}>Register member</Link>
            <Link href="/expenses/new" className={btnGhost}>Record expense</Link>
            <Link href="/payments/new" className={btn}>Record payment</Link>
          </>
        }
      />

      {pendingReports > 0 && (
        <Link
          href="/bereavements"
          className="mb-5 block rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
        >
          <span className="font-semibold">
            {pendingReports} bereavement report{pendingReports > 1 ? "s" : ""} from members waiting for approval
          </span>{" "}
          → review
        </Link>
      )}

      {pending.signups + pending.enrolments > 0 && (
        <Link
          href="/members/signups"
          className="mb-5 block rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 hover:bg-emerald-100"
        >
          <span className="font-semibold">
            {[
              pending.signups > 0 && `${pending.signups} new sign-up${pending.signups > 1 ? "s" : ""}`,
              pending.enrolments > 0 &&
                `${pending.enrolments} request${pending.enrolments > 1 ? "s" : ""} to join the welfare scheme`,
            ]
              .filter(Boolean)
              .join(" and ")}{" "}
            waiting for approval
          </span>{" "}
          → review
        </Link>
      )}

      {pending.by_hand > 0 && (
        <Link
          href="/messages?show=manual"
          className="mb-5 block rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 hover:bg-amber-100"
        >
          <span className="font-semibold">
            {pending.by_hand} message{pending.by_hand > 1 ? "s are" : " is"} waiting to be sent from your phone or email
          </span>{" "}
          → send
        </Link>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Active members"
          value={String(count("active"))}
          hint={`${church.welfare} in the welfare scheme · ${count("inactive")} inactive · ${count("deceased")} deceased`}
        />
        <Stat
          label={`Collected · ${periodLabel(period)}`}
          value={money(collected, currency)}
          hint={`of ${money(expected, currency)} expected`}
        />
        <Stat
          label="Not yet paid this month"
          value={String(unpaid)}
          hint={<Link href={`/payments?month=${period}&show=unpaid`} className="underline">See who</Link>}
          tone={unpaid > 0 ? "bad" : "good"}
        />
        <Stat
          label="Fund balance"
          value={money(income - spent, currency)}
          hint={`${money(income, currency)} in · ${money(spent, currency)} out (${money(spentThisMonth, currency)} this month)`}
          tone={income - spent < 0 ? "bad" : "good"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Birthdays & anniversaries" icon="cake" tone="rose" count={upcoming.length}>
          <p className="-mt-2 mb-3 text-xs text-stone-500">Active members, next 30 days</p>
          {upcoming.length === 0 ? (
            <p className="text-sm text-stone-500">
              None coming up. Add dates of birth and wedding dates on member records to see them here.
            </p>
          ) : (
            <ul className="divide-y divide-stone-100">
              {upcoming.slice(0, 10).map((e) => {
                const [, mm, dd] = e.date.split("-").map(Number);
                const turning = yearsSince(e.date) + (e.days === 0 ? 0 : 1);
                return (
                  <li key={`${e.id}-${e.kind}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <div>
                      <Link href={`/members/${e.id}`} className="font-medium text-indigo-700 hover:underline">{e.full_name}</Link>
                      <div className="text-xs text-stone-500">
                        {e.kind === "Birthday" ? `Turns ${turning}` : `${turning} years married`} · {dd} {MONTHS[mm - 1]}
                      </div>
                    </div>
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ${
                      e.days === 0 ? "bg-rose-50 text-rose-700 ring-rose-200" : "bg-stone-50 text-stone-600 ring-stone-200"
                    }`}>
                      {e.kind === "Birthday" ? "🎂" : "💍"} {e.days === 0 ? "Today" : e.days === 1 ? "Tomorrow" : `in ${e.days} days`}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
        <Card
          title="Home cell groups"
          icon="groups"
          tone="amber"
          count={church.groups}
          actions={<Link href="/groups" className="text-sm text-indigo-700 hover:underline">All</Link>}
        >
          {church.groups === 0 ? (
            <Empty href="/groups/new" cta="Create a cell group">No cell groups yet.</Empty>
          ) : (
            <div className="space-y-3 text-sm">
              <p>
                <span className="text-2xl font-semibold tabular-nums">{count("active") - church.no_group}</span>{" "}
                <span className="text-stone-600">of {count("active")} active members are in a cell group.</span>
              </p>
              {church.no_group > 0 && (
                <Link href="/members?cell=none" className="inline-block text-indigo-700 hover:underline">
                  {church.no_group} not in a group yet → assign them
                </Link>
              )}
            </div>
          )}
        </Card>
        <Card
          title="Coming up"
          icon="event"
          tone="cyan"
          actions={<Link href="/events" className="text-sm text-indigo-700 hover:underline">Calendar</Link>}
          footer={
            <Link href="/volunteers" className="text-indigo-700 hover:underline">
              {serving.week} volunteer {serving.week === 1 ? "slot" : "slots"} on the rota this week
              {serving.unmarked > 0 && ` · ${serving.unmarked} past ${serving.unmarked === 1 ? "slot" : "slots"} to mark`}
            </Link>
          }
        >
          {comingUp.length === 0 ? (
            <Empty href="/events/new" cta="Add an event">Nothing on the calendar in the next 30 days.</Empty>
          ) : (
            <ul className="-my-1 divide-y divide-stone-100">
              {comingUp.map((e) => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div>
                    <Link href={`/events/${e.id}`} className="font-medium text-indigo-700 hover:underline">{e.title}</Link>
                    <div className="text-xs text-stone-500">
                      {e.starts_on === now ? "Today" : shortDate(e.starts_on)}{e.start_time && `, ${e.start_time}`}
                    </div>
                  </div>
                  {e.registered > 0 && <span className="text-xs text-stone-500">{e.registered} registered</span>}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Recent payments" icon="payments" tone="emerald" actions={<Link href="/payments" className="text-sm text-indigo-700 hover:underline">All</Link>}>
          {recentPayments.length === 0 ? (
            <Empty href="/payments/new" cta="Record payment">No payments yet.</Empty>
          ) : (
            <Table head={<tr><th className={th}>Member</th><th className={th}>For</th><th className={`${th} text-right`}>Amount</th></tr>}>
              {recentPayments.map((p) => (
                <tr key={p.id}>
                  <td className={td}>
                    <Link href={`/members/${p.member_id}`} className="font-medium hover:underline">{p.full_name}</Link>
                    <div className="text-xs text-stone-500">paid {dateLabel(p.paid_on)}</div>
                  </td>
                  <td className={td}>{periodLabel(p.period)}</td>
                  <td className={`${td} text-right tabular-nums`}>{money(p.amount, currency)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
        <Card title="Recent expenses" icon="expenses" tone="amber" actions={<Link href="/expenses" className="text-sm text-indigo-700 hover:underline">All</Link>}>
          {recentExpenses.length === 0 ? (
            <Empty href="/expenses/new" cta="Record expense">No expenses yet.</Empty>
          ) : (
            <Table head={<tr><th className={th}>Expense</th><th className={th}>Date</th><th className={`${th} text-right`}>Cost</th></tr>}>
              {recentExpenses.map((e) => (
                <tr key={e.id}>
                  <td className={td}>
                    <div className="font-medium">{e.expense_type}</div>
                    {e.full_name && <div className="text-xs text-stone-500">for {e.full_name}</div>}
                  </td>
                  <td className={td}>{dateLabel(e.spent_on)}</td>
                  <td className={`${td} text-right tabular-nums`}>{money(e.amount, currency)}</td>
                </tr>
              ))}
            </Table>
          )}
        </Card>
      </div>
    </>
  );
}
