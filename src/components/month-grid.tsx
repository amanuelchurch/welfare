import type { Member } from "@/lib/db";
import { currentPeriod, money, MONTHS, pad } from "@/lib/format";

/** Jan–Dec of one year, coloured paid / partial / unpaid for a member. */
export function MonthGrid({
  member,
  byPeriod,
  year,
  className = "grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12",
}: {
  member: Pick<Member, "join_date" | "monthly_dues" | "status">;
  byPeriod: Map<string, number>;
  year: number;
  className?: string;
}) {
  const now = currentPeriod();
  return (
    <div className={className}>
      {MONTHS.map((name, i) => {
        const p = `${year}-${pad(i + 1)}`;
        const paid = byPeriod.get(p) ?? 0;
        const due = member.join_date.slice(0, 7) <= p && p <= now && member.status === "active";
        const full = paid > 0 && paid >= member.monthly_dues;
        const style = full
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : paid > 0
            ? "border-amber-200 bg-amber-50 text-amber-800"
            : due && member.monthly_dues > 0
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-stone-200 bg-stone-50 text-stone-400";
        return (
          <div key={p} className={`rounded-lg border px-2 py-2 text-center ${style}`}>
            <div className="text-xs font-semibold">{name}</div>
            <div className="mt-1 text-xs tabular-nums">{paid > 0 ? money(paid) : due ? "unpaid" : "—"}</div>
          </div>
        );
      })}
    </div>
  );
}
