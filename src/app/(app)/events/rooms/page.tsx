import Link from "next/link";
import { sql, type Facility } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { addDays, shortDate, timeRange, today } from "@/lib/format";
import { bookRoom, createFacility, deleteBooking, deleteFacility, updateFacility } from "@/app/actions/events";
import { ConfirmButton } from "@/components/confirm-button";
import { Icon } from "@/components/icons";
import { btn, btnGhost, Card, Flash, input, label, PageHeader } from "@/components/ui";

// How far ahead the room schedule looks.
const AHEAD = 30;

type Slot = {
  id: number;
  booking: boolean;
  room: string;
  title: string;
  starts_on: string;
  ends_on: string;
  start_time: string | null;
  end_time: string | null;
  booked_by: string | null;
};

export default async function RoomsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const now = today();
  const until = addDays(now, AHEAD);
  const [rooms, slots] = await Promise.all([
    sql<(Facility & { upcoming: number })[]>`
      SELECT f.*,
        (SELECT COUNT(*)::int FROM events e WHERE e.facility_id = f.id AND e.ends_on >= ${now})
        + (SELECT COUNT(*)::int FROM facility_bookings b WHERE b.facility_id = f.id AND b.booked_on >= ${now}) AS upcoming
      FROM facilities f ORDER BY lower(f.name)`,
    sql<Slot[]>`
      SELECT e.id, false AS booking, f.name AS room, e.title, e.starts_on, e.ends_on, e.start_time, e.end_time, e.contact_name AS booked_by
      FROM events e JOIN facilities f ON f.id = e.facility_id
      WHERE e.starts_on <= ${until} AND e.ends_on >= ${now}
      UNION ALL
      SELECT b.id, true, f.name, b.title, b.booked_on, b.booked_on, b.start_time, b.end_time, b.booked_by
      FROM facility_bookings b JOIN facilities f ON f.id = b.facility_id
      WHERE b.booked_on BETWEEN ${now} AND ${until}
      ORDER BY 5, 7 NULLS FIRST, 3`,
  ]);
  // A multi-day event shows from today (if it started earlier) under its first day.
  const days = Map.groupBy(slots, (s) => (s.starts_on < now ? now : s.starts_on));

  return (
    <>
      <PageHeader
        icon="door"
        tone="cyan"
        eyebrow="Events"
        title="Rooms & bookings"
        subtitle="Book rooms for meetings, rehearsals and other uses; events reserve their room too"
        actions={<Link href="/events" className={btnGhost}>Calendar</Link>}
      />
      <Flash error={sp.error} saved={sp.saved} />

      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Card title={`Next ${AHEAD} days`} icon="clock" tone="sky" count={slots.length}>
            {slots.length === 0 ? (
              <p className="text-sm text-stone-500">Every room is free.</p>
            ) : (
              <div className="space-y-4">
                {[...days].map(([day, list]) => (
                  <div key={day}>
                    <h3 className="mb-1 border-b border-stone-100 pb-1 text-sm font-semibold text-stone-800">{day === now ? "Today" : shortDate(day)}</h3>
                    <ul className="divide-y divide-stone-50">
                      {list.map((s) => (
                        <li key={`${s.booking}-${s.id}`} className="flex items-center gap-3 py-1.5 text-sm">
                          <span className="w-28 shrink-0 text-xs tabular-nums text-stone-500">{timeRange(s.start_time, s.end_time) || "All day"}</span>
                          <div className="min-w-0 flex-1">
                            <span className="font-medium text-stone-800">{s.room}</span>
                            {" · "}
                            {s.booking ? s.title : <Link href={`/events/${s.id}`} className="text-indigo-700 hover:underline">{s.title}</Link>}
                            {s.ends_on !== s.starts_on && <span className="text-xs text-stone-500"> (until {shortDate(s.ends_on)})</span>}
                            {s.booked_by && <div className="text-xs text-stone-500">{s.booked_by}</div>}
                          </div>
                          {s.booking && (
                            <form action={deleteBooking.bind(null, s.id)}>
                              <ConfirmButton message={`Cancel the booking of ${s.room} for ${s.title}?`} className="text-stone-400 hover:text-rose-700">
                                <span className="sr-only">Cancel booking</span>
                                <Icon name="close" className="h-4 w-4" />
                              </ConfirmButton>
                            </form>
                          )}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4 lg:col-span-5">
          <Card title="Book a room" icon="calendar" tone="emerald">
            {rooms.length === 0 ? (
              <p className="text-sm text-stone-500">Add the church&apos;s rooms below first.</p>
            ) : (
              <form action={bookRoom} className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className={label}>Room</label>
                  <select name="facility_id" required defaultValue="" className={input}>
                    <option value="" disabled>Choose…</option>
                    {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className={label}>Date</label>
                  <input name="booked_on" type="date" required min={now} defaultValue={now} className={input} />
                </div>
                <div className="sm:col-span-2">
                  <label className={label}>What for</label>
                  <input name="title" required className={input} placeholder="e.g. Choir practice, Elders' meeting" />
                </div>
                <div>
                  <label className={label}>From</label>
                  <input name="start_time" type="time" className={input} />
                </div>
                <div>
                  <label className={label}>Until</label>
                  <input name="end_time" type="time" className={input} />
                </div>
                <div className="sm:col-span-2">
                  <label className={label}>Booked by</label>
                  <input name="booked_by" className={input} placeholder="Who to contact about it" />
                </div>
                <div className="sm:col-span-2">
                  <button className={btn}>Book room</button>
                  <p className="mt-1 text-xs text-stone-500">Without times, the room is booked for the whole day.</p>
                </div>
              </form>
            )}
          </Card>

          <Card title="Rooms" icon="door" tone="cyan" count={rooms.length}>
            {rooms.length > 0 && (
              <ul className="-mt-1 mb-4 divide-y divide-stone-100">
                {rooms.map((r) => (
                  <li key={r.id} className="py-2 text-sm">
                    <details>
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-2">
                        <span>
                          <span className="font-medium">{r.name}</span>
                          {r.capacity && <span className="text-stone-500"> · seats {r.capacity}</span>}
                          {r.notes && <span className="block text-xs text-stone-500">{r.notes}</span>}
                        </span>
                        <span className="text-xs text-stone-500">{r.upcoming} booked · <span className="text-indigo-700">edit</span></span>
                      </summary>
                      <form action={updateFacility.bind(null, r.id)} className="mt-2 grid gap-2 sm:grid-cols-[1fr_6rem]">
                        <input name="name" required defaultValue={r.name} aria-label="Room name" className={input} />
                        <input name="capacity" type="number" min="1" defaultValue={r.capacity ?? ""} aria-label="Seats" placeholder="Seats" className={input} />
                        <input name="notes" defaultValue={r.notes ?? ""} aria-label="Notes" placeholder="Notes (equipment, where the key is…)" className={`${input} sm:col-span-2`} />
                        <div className="flex items-center gap-4 sm:col-span-2">
                          <button className={btnGhost}>Save</button>
                          <ConfirmButton
                            message={`Delete ${r.name}? Its bookings are cancelled; events in it keep their date without a room.`}
                            formAction={deleteFacility.bind(null, r.id)}
                          >
                            Delete room
                          </ConfirmButton>
                        </div>
                      </form>
                    </details>
                  </li>
                ))}
              </ul>
            )}
            <form action={createFacility} className="grid gap-2 sm:grid-cols-[1fr_6rem_auto]">
              <input name="name" required aria-label="Room name" placeholder="Room name, e.g. Main hall" className={input} />
              <input name="capacity" type="number" min="1" aria-label="Seats" placeholder="Seats" className={input} />
              <button className={btnGhost}>Add room</button>
            </form>
          </Card>
        </div>
      </div>
    </>
  );
}
