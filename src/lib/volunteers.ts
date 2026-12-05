import "server-only";
import type { Fragment } from "postgres";
import { sql, type VolunteerShift } from "./db";

export type RotaShift = VolunteerShift & { full_name: string; team: string; event_title: string | null };

/** Rota entries matching `where` (on volunteer_shifts s), in the order they happen. */
export function rota(where: Fragment) {
  return sql<RotaShift[]>`
    SELECT s.*, m.full_name, t.name AS team, e.title AS event_title
    FROM volunteer_shifts s
    JOIN members m ON m.id = s.member_id
    JOIN ministry_teams t ON t.id = s.team_id
    LEFT JOIN events e ON e.id = s.event_id
    WHERE ${where}
    ORDER BY s.serves_on, s.start_time NULLS FIRST, lower(t.name), lower(m.full_name)`;
}
