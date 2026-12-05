import "server-only";
import { sql } from "./db";

export const FAMILY_ROLES = ["Head", "Spouse", "Child", "Parent", "Sibling", "Other relative"];

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** The choices the member form offers: cell groups, and the tags already given to someone. */
export async function memberFormOptions() {
  const [cellGroups, tags] = await Promise.all([
    sql<{ id: number; name: string }[]>`SELECT id, name FROM cell_groups ORDER BY lower(name)`,
    allTags(),
  ]);
  return { cellGroups, knownTags: tags };
}

export async function allTags() {
  const rows = await sql<{ tag: string }[]>`
    SELECT DISTINCT unnest(tags) AS tag FROM members ORDER BY 1`;
  return rows.map((r) => r.tag);
}

export const EVENT_KINDS = ["Service", "Conference", "Wedding", "Funeral", "Special event", "Meeting", "Outreach", "Other"];
