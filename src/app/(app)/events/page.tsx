import Link from "next/link";
import { sql, type ChurchEvent } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, addMonths, currentPeriod, dateRange, pad, periodLabel, shortDate, timeRange, today } from "@/lib/format";
import { btn, btnGhost, Card, Empty, ExportLink, Flash, PageHeader } from "@/components/ui";

type CalendarItem = { id: number; title: string; starts_on: string; ends_on: string; start_time: string | null; booking: boolean };
type Upcoming = ChurchEvent & { room: string | null; registered: number };

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ month?: string; saved?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : currentPeriod();
  const [y, m] = month.split("-").map(Number);
  const first = `${month}-01`;
  const daysInMonth = new Date(y, m, 0).getDate();
  const last = `${month}-${pad(daysInMonth)}`;
  const now = today();

  const [items, upcoming] = await Promise.all([
    sql<CalendarItem[]>`
      SELECT id, title, starts_on, ends_on, start_time, false AS booking FROM events
      WHERE starts_on <= ${last} AND ends_on >= ${first}
      UNION ALL
      SELECT b.id, b.title || ' · ' || f.name, b.booked_on, b.booked_on, b.start_time, true FROM facility_bookings b
      JOIN facilities f ON f.id = b.facility_id WHERE b.booked_on BETWEEN ${first} AND ${last}
      ORDER BY 6, 5 NULLS FIRST, 2`,
    sql<Upcoming[]>`
      SELECT e.*, f.name AS room,
        COALESCE((SELECT SUM(people) FROM event_registrations r WHERE r.event_id = e.id), 0)::int AS registered
      FROM events e LEFT JOIN facilities f ON f.id = e.facility_id
      WHERE e.ends_on >= ${now} ORDER BY e.starts_on, e.start_time NULLS FIRST LIMIT 12`,
  ]);

  // Monday-first weeks; blank cells before the 1st and after the last day.
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => addDays(first, i))];
  while (cells.length % 7) cells.push(null);
  const on = (day: string) => items.filter((i) => i.starts_on <= day && i.ends_on >= day);

  return (
    <>
      <PageHeader
        icon="event"
        tone="cyan"
        title="Events"
        subtitle="Services, conferences, weddings and everything on the church calendar"
        actions={
          <>
            <Link href="/events/rooms" className={btnGhost}>Rooms & bookings</Link>
            <ExportLink kind="registrations">Export registrations</ExportLink>
            <Link href="/events/new" className={btn}>New event</Link>
          </>
        }
      />
      <Flash saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <Card
            title={periodLabel(month)}
            icon="calendar"
            tone="cyan"
            actions={
              <div className="flex gap-3 text-sm">
                <Link href={`?month=${addMonths(month, -1)}`} className="text-indigo-700 hover:underline">← Previous</Link>
                {month !== currentPeriod() && <Link href="/events" className="text-indigo-700 hover:underline">Today</Link>}
                <Link href={`?month=${addMonths(month, 1)}`} className="text-indigo-700 hover:underline">Next →</Link>
              </div>
            }
          >
            <div className="hidden grid-cols-7 overflow-hidden rounded-md border border-stone-200 text-xs sm:grid">
              {WEEKDAYS.map((d) => (
                <div key={d} className="border-b border-stone-200 bg-stone-50 px-2 py-1.5 font-semibold uppercase tracking-wide text-stone-500">{d}</div>
              ))}
              {cells.map((day, i) => (
                <div key={i} className={`min-h-24 border-b border-r border-stone-100 p-1 [&:nth-child(7n)]:border-r-0 ${day ? "" : "bg-stone-50/60"}`}>
                  {day && (
                    <>
                      <Link
                        href={`/events/new?date=${day}`}
                        title="New event on this day"
                        className={`mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs hover:bg-indigo-50 ${
                          day === now ? "bg-indigo-700 font-semibold text-white hover:bg-indigo-800" : "text-stone-600"
                        }`}
                      >
                        {Number(day.slice(8))}
                      </Link>
                      <ul className="space-y-0.5">
                        {on(day).map((e) => (
                          <li key={`${e.booking}-${e.id}`}>
                            {e.booking ? (
                              <Link href="/events/rooms" className="block truncate rounded bg-stone-100 px-1 py-0.5 text-stone-600 hover:bg-stone-200">
                                {e.start_time && `${e.start_time} `}{e.title}
                              </Link>
                            ) : (
                              <Link href={`/events/${e.id}`} className="block truncate rounded bg-cyan-50 px-1 py-0.5 font-medium text-cyan-900 ring-1 ring-cyan-200 hover:bg-cyan-100">
                                {e.start_time && e.starts_on === day && `${e.start_time} `}{e.title}
                              </Link>
                            )}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </div>
              ))}
            </div>

            {/* Phones: the month as a list. */}
            <ul className="divide-y divide-stone-100 sm:hidden">
              {cells.filter((d): d is string => !!d && on(d).length > 0).map((day) => (
                <li key={day} className="py-2">
                  <div className="text-xs font-semibold text-stone-500">{shortDate(day)}</div>
                  {on(day).map((e) => (
                    <Link key={`${e.booking}-${e.id}`} href={e.booking ? "/events/rooms" : `/events/${e.id}`} className={`block text-sm ${e.booking ? "text-stone-600" : "font-medium text-indigo-700"}`}>
                      {e.start_time && `${e.start_time} `}{e.title}
                    </Link>
                  ))}
                </li>
              ))}
              {items.length === 0 && <li className="py-2 text-sm text-stone-500">Nothing this month.</li>}
            </ul>
            <p className="mt-2 text-xs text-stone-500">Grey entries are room bookings. Click a day to add an event on it.</p>
          </Card>
        </div>

        <div className="lg:col-span-4">
          <Card title="Coming up" icon="event" tone="cyan" count={upcoming.length}>
            {upcoming.length === 0 ? (
              <Empty href="/events/new" cta="Add an event">Nothing on the calendar yet.</Empty>
            ) : (
              <ul className="-my-1 divide-y divide-stone-100">
                {upcoming.map((e) => (
                  <li key={e.id} className="py-2.5">
                    <Link href={`/events/${e.id}`} className="font-medium text-indigo-700 hover:underline">{e.title}</Link>
                    <div className="text-xs text-stone-500">
                      {[e.kind, dateRange(e.starts_on, e.ends_on), timeRange(e.start_time, e.end_time), e.room ?? e.location].filter(Boolean).join(" · ")}
                    </div>
                    {e.registration && (
                      <div className="mt-0.5 text-xs text-stone-700">
                        {e.registered} registered{e.capacity ? ` of ${e.capacity}` : ""}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
