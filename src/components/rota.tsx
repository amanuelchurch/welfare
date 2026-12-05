import Link from "next/link";
import type { RotaShift } from "@/lib/volunteers";
import { shortDate, today } from "@/lib/format";
import { deleteShift, remindDay, remindShift, setShiftStatus } from "@/app/actions/volunteers";
import { ConfirmButton } from "./confirm-button";
import { Icon } from "./icons";

const STATUS = {
  scheduled: "bg-sky-50 text-sky-800 ring-sky-200",
  served: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  absent: "bg-rose-50 text-rose-700 ring-rose-200",
};

export function ShiftStatusBadge({ status }: { status: keyof typeof STATUS }) {
  return <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium capitalize ring-1 ${STATUS[status]}`}>{status}</span>;
}

const action = "text-xs font-medium text-indigo-700 hover:underline";

/**
 * Rota entries grouped by day. Days still to come can be reminded; once the day has come, each
 * entry is marked served or absent, which is how participation is tracked.
 */
export function Rota({ shifts, back, show = ["member", "team"] }: { shifts: RotaShift[]; back: string; show?: ("member" | "team")[] }) {
  const now = today();
  const days = Map.groupBy(shifts, (s) => s.serves_on);
  return (
    <div className="space-y-4">
      {[...days].map(([day, list]) => {
        const toRemind = day >= now && list.some((s) => s.status === "scheduled" && !s.reminded_at);
        return (
          <div key={day}>
            <div className="mb-1 flex items-center justify-between gap-2 border-b border-stone-100 pb-1">
              <h3 className="text-sm font-semibold text-stone-800">
                {day === now ? "Today" : shortDate(day)}
                {day.slice(0, 4) !== now.slice(0, 4) && ` ${day.slice(0, 4)}`}
              </h3>
              {toRemind && (
                <form action={remindDay.bind(null, day, back)}>
                  <button className={action}>Remind all</button>
                </form>
              )}
            </div>
            <ul className="divide-y divide-stone-50">
              {list.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 text-sm">
                  <div className="min-w-0 flex-1">
                    {show.includes("member") && (
                      <Link href={`/members/${s.member_id}#volunteering`} className="font-medium text-indigo-700 hover:underline">{s.full_name}</Link>
                    )}
                    <span className="text-stone-600">
                      {show.includes("member") && " · "}
                      {[show.includes("team") && s.team, s.position, s.start_time].filter(Boolean).join(" · ")}
                    </span>
                    {s.event_id && s.event_title && (
                      <Link href={`/events/${s.event_id}`} className="ml-1 text-xs text-stone-500 hover:underline">({s.event_title})</Link>
                    )}
                  </div>
                  <ShiftStatusBadge status={s.status} />
                  <div className="flex items-center gap-3">
                    {s.status === "scheduled" && day <= now && (
                      <>
                        <form action={setShiftStatus.bind(null, s.id, "served", back)}><button className={action}>Served</button></form>
                        <form action={setShiftStatus.bind(null, s.id, "absent", back)}><button className={action}>Absent</button></form>
                      </>
                    )}
                    {s.status === "scheduled" && day >= now && (
                      s.reminded_at ? (
                        <span className="flex items-center gap-1 text-xs text-stone-500"><Icon name="check" className="h-3.5 w-3.5" /> Reminded</span>
                      ) : (
                        <form action={remindShift.bind(null, s.id, back)}><button className={action}>Remind</button></form>
                      )
                    )}
                    {s.status !== "scheduled" && (
                      <form action={setShiftStatus.bind(null, s.id, "scheduled", back)}><button className="text-xs text-stone-500 hover:underline">Undo</button></form>
                    )}
                    <form action={deleteShift.bind(null, s.id, back)}>
                      <ConfirmButton message={`Take ${s.full_name} off the rota for ${shortDate(day)}?`} className="text-stone-400 hover:text-rose-700">
                        <span className="sr-only">Remove from rota</span>
                        <Icon name="close" className="h-4 w-4" />
                      </ConfirmButton>
                    </form>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
