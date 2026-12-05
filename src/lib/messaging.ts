import "server-only";
import type { Fragment } from "postgres";
import { sql, type Channel, type FollowUpRule, type Message, type MessageRecipient } from "./db";
import { getSettings } from "./settings";
import { intlNumber } from "./portal";
import { addDays, currentPeriod, dateLabel, dayOf, daysUntilNext, shortDate, timeRange, today, yearsSince } from "./format";

// SMS goes through Twilio and email through Resend when their keys are set (see README → Messages).
// Without them a message is still prepared, and waits as 'manual' for an admin to send it from
// their own phone or email.
export function canSend(channel: Channel) {
  return channel === "sms"
    ? !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && process.env.TWILIO_FROM)
    : !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

async function providerError(res: Response) {
  const body = await res.json().catch(() => null);
  return new Error(body?.message ?? `The service answered ${res.status}`);
}

async function sendSms(to: string, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID!;
  const from = process.env.TWILIO_FROM!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: `Basic ${Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64")}` },
    // TWILIO_FROM is a phone number, or a Messaging Service (MG…) that picks the number itself.
    body: new URLSearchParams({ To: to, Body: body, ...(from.startsWith("MG") ? { MessagingServiceSid: from } : { From: from }) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw await providerError(res);
}

async function sendEmail(to: string, subject: string, body: string) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: [to],
      subject,
      text: body,
      ...(process.env.EMAIL_REPLY_TO && { reply_to: process.env.EMAIL_REPLY_TO }),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw await providerError(res);
}

/** Fills placeholders like {first_name} or {event}; ones it doesn't know are left as they are. */
export function fill(text: string, vars: Record<string, string>) {
  return text.replace(/\{(\w+)\}/g, (all, key: string) => vars[key] ?? all);
}

export const firstName = (name: string) => name.split(" ")[0];

type Person = { member_id: number | null; name: string; phone: string | null; email: string | null };

/**
 * Who a message's audience is, e.g. "group:4" (a cell group), "team:2", "event:9" (everyone
 * registered for it, guests too), "member:12" or "tag:Choir", and a name for it. Null when what it
 * names no longer exists.
 */
export async function resolveAudience(audience: string): Promise<{ label: string; people: Person[] } | null> {
  const split = audience.indexOf(":");
  const kind = split < 0 ? audience : audience.slice(0, split);
  const arg = split < 0 ? "" : audience.slice(split + 1);
  const id = Number(arg) || 0;
  const members = (where: Fragment) => sql<Person[]>`
    SELECT m.id AS member_id, m.full_name AS name, m.phone, m.email FROM members m
    WHERE m.status = 'active' AND ${where} ORDER BY lower(m.full_name)`;
  const named = async (label: string | undefined, people: () => Promise<Person[]>) =>
    label === undefined ? null : { label, people: await people() };

  switch (kind) {
    case "all":
      return named("All active members", () => members(sql`true`));
    case "welfare":
      return named("Welfare scheme members", () => members(sql`m.in_welfare`));
    case "unpaid": {
      const period = currentPeriod();
      return named("Welfare members who haven't paid this month", () =>
        members(sql`m.in_welfare AND m.monthly_dues > 0 AND substr(m.join_date, 1, 7) <= ${period}
          AND COALESCE((SELECT SUM(amount) FROM payments p WHERE p.member_id = m.id AND p.period = ${period}), 0) < m.monthly_dues`),
      );
    }
    case "nogroup":
      return named("Members not in a cell group", () => members(sql`m.cell_group_id IS NULL`));
    case "volunteers":
      return named("All volunteers", () =>
        members(sql`EXISTS (SELECT 1 FROM volunteers v WHERE v.member_id = m.id AND v.active)`),
      );
    case "group": {
      const [g] = await sql<{ name: string }[]>`SELECT name FROM cell_groups WHERE id = ${id}`;
      // "Bole cell" stays as it is; "Hope house" becomes "Hope house cell group".
      return named(g && (/\b(cell|group)\b/i.test(g.name) ? g.name : `${g.name} cell group`), () =>
        members(sql`m.cell_group_id = ${id}`),
      );
    }
    case "team": {
      const [t] = await sql<{ name: string }[]>`SELECT name FROM ministry_teams WHERE id = ${id}`;
      return named(t && (/\bteam\b/i.test(t.name) ? t.name : `${t.name} team`), () =>
        members(sql`EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id = ${id} AND tm.member_id = m.id)`),
      );
    }
    case "tag":
      return named(arg ? `Tagged “${arg}”` : undefined, () =>
        members(sql`EXISTS (SELECT 1 FROM unnest(m.tags) t WHERE lower(t) = lower(${arg}))`),
      );
    case "member": {
      const people = await sql<Person[]>`
        SELECT id AS member_id, full_name AS name, phone, email FROM members WHERE id = ${id} AND status != 'deceased'`;
      return people[0] ? { label: people[0].name, people } : null;
    }
    case "event": {
      const [e] = await sql<{ title: string }[]>`SELECT title FROM events WHERE id = ${id}`;
      return named(e && `Registered for ${e.title}`, () => registrants(sql`r.event_id = ${id}`));
    }
    case "registration": {
      const people = await registrants(sql`r.id = ${id}`);
      return people[0] ? { label: people[0].name, people } : null;
    }
    default:
      return null;
  }
}

/** People registered for an event; a member's own details fill in what the registration left out. */
function registrants(where: Fragment) {
  return sql<Person[]>`
    SELECT r.member_id, r.full_name AS name, COALESCE(r.phone, m.phone) AS phone, COALESCE(r.email, m.email) AS email
    FROM event_registrations r LEFT JOIN members m ON m.id = r.member_id
    WHERE ${where} ORDER BY lower(r.full_name)`;
}

/** The audiences an admin can pick when writing a message, with how many people each reaches. */
export async function audienceChoices() {
  const [[counts], groups, teams, events, tags] = await Promise.all([
    sql<{ all: number; welfare: number; volunteers: number; nogroup: number }[]>`
      SELECT COUNT(*)::int AS all, COUNT(*) FILTER (WHERE in_welfare)::int AS welfare,
        COUNT(*) FILTER (WHERE EXISTS (SELECT 1 FROM volunteers v WHERE v.member_id = m.id AND v.active))::int AS volunteers,
        COUNT(*) FILTER (WHERE cell_group_id IS NULL)::int AS nogroup
      FROM members m WHERE status = 'active'`,
    sql<{ id: number; name: string; n: number }[]>`
      SELECT g.id, g.name, COUNT(m.id)::int AS n FROM cell_groups g
      LEFT JOIN members m ON m.cell_group_id = g.id AND m.status = 'active'
      GROUP BY g.id ORDER BY lower(g.name)`,
    sql<{ id: number; name: string; n: number }[]>`
      SELECT t.id, t.name, COUNT(tm.member_id)::int AS n FROM ministry_teams t
      LEFT JOIN team_members tm ON tm.team_id = t.id GROUP BY t.id ORDER BY lower(t.name)`,
    sql<{ id: number; title: string; starts_on: string; n: number }[]>`
      SELECT e.id, e.title, e.starts_on, COUNT(r.id)::int AS n FROM events e
      JOIN event_registrations r ON r.event_id = e.id
      WHERE e.ends_on >= ${addDays(today(), -30)} GROUP BY e.id ORDER BY e.starts_on`,
    sql<{ tag: string; n: number }[]>`
      SELECT t AS tag, COUNT(*)::int AS n FROM members, unnest(tags) t WHERE status = 'active' GROUP BY t ORDER BY lower(t)`,
  ]);
  return [
    {
      group: "Everyone",
      options: [
        { value: "all", label: `All active members (${counts.all})` },
        { value: "welfare", label: `Welfare scheme members (${counts.welfare})` },
        { value: "unpaid", label: "Welfare members who haven't paid this month" },
        { value: "volunteers", label: `All volunteers (${counts.volunteers})` },
        { value: "nogroup", label: `Members not in a cell group (${counts.nogroup})` },
      ],
    },
    { group: "Cell groups", options: groups.map((g) => ({ value: `group:${g.id}`, label: `${g.name} (${g.n})` })) },
    { group: "Ministry teams", options: teams.map((t) => ({ value: `team:${t.id}`, label: `${t.name} (${t.n})` })) },
    {
      group: "Event registrations",
      options: events.map((e) => ({ value: `event:${e.id}`, label: `${e.title}, ${dateLabel(e.starts_on)} (${e.n})` })),
    },
    { group: "Ministries and tags", options: tags.map((t) => ({ value: `tag:${t.tag}`, label: `${t.tag} (${t.n})` })) },
  ].filter((g) => g.options.length > 0);
}

/** Saves a message to go out at `sendAt` (now by default). Null if the audience no longer exists. */
export async function queueMessage(m: {
  channel: Channel;
  audience: string;
  subject?: string | null;
  body: string;
  kind?: Message["kind"];
  sendAt?: Date;
  createdBy?: string;
}) {
  const resolved = await resolveAudience(m.audience);
  if (!resolved) return null;
  const [row] = await sql<{ id: number }[]>`
    INSERT INTO messages ${sql({
      channel: m.channel,
      audience: m.audience,
      audience_label: resolved.label,
      subject: m.subject || null,
      body: m.body,
      kind: m.kind ?? "message",
      send_at: m.sendAt ?? new Date(),
      created_by: m.createdBy ?? null,
    })}
    RETURNING id`;
  return row.id;
}

/** Lists who a message goes to (the first time), then sends to everyone not yet reached. */
async function deliver(m: Message) {
  const { churchName, countryCode } = await getSettings();
  const [{ n }] = await sql<{ n: number }[]>`SELECT COUNT(*)::int AS n FROM message_recipients WHERE message_id = ${m.id}`;
  if (n === 0) {
    const people = (await resolveAudience(m.audience))?.people ?? [];
    const seen = new Set<string>();
    const rows = people.flatMap((p) => {
      const address = (m.channel === "sms" ? p.phone : p.email)?.trim() || null;
      // Family members often share a phone or email; they get one message.
      const key = address && (m.channel === "sms" ? address.replace(/\D/g, "").slice(-9) : address.toLowerCase());
      if (key && seen.has(key)) return [];
      if (key) seen.add(key);
      return [{
        message_id: m.id,
        member_id: p.member_id,
        name: p.name,
        address,
        status: address ? "pending" : "skipped",
        error: address ? null : m.channel === "sms" ? "No phone number" : "No email address",
      }];
    });
    if (rows.length) await sql`INSERT INTO message_recipients ${sql(rows)}`;
  }

  if (!canSend(m.channel)) {
    // Waits for an admin to send it by hand, unless there's no one to send it to.
    await sql`
      UPDATE messages SET status = CASE WHEN EXISTS (
        SELECT 1 FROM message_recipients WHERE message_id = ${m.id} AND status = 'pending') THEN 'manual' ELSE 'failed' END
      WHERE id = ${m.id}`;
    return;
  }

  const pending = await sql<MessageRecipient[]>`
    SELECT * FROM message_recipients WHERE message_id = ${m.id} AND status = 'pending' ORDER BY id`;
  // A few at a time, so a big group goes out quickly without flooding the service.
  for (let i = 0; i < pending.length; i += 5) {
    await Promise.all(
      pending.slice(i, i + 5).map(async (r) => {
        const vars = { name: r.name, first_name: firstName(r.name), church: churchName };
        try {
          if (m.channel === "sms") {
            const to = intlNumber(r.address, countryCode);
            if (!to) throw new Error("Can't tell the country: save the number with + or set the country code in Settings");
            await sendSms(`+${to}`, fill(m.body, vars));
          } else {
            await sendEmail(r.address!, fill(m.subject || churchName, vars), fill(m.body, vars));
          }
          await sql`UPDATE message_recipients SET status = 'sent', error = NULL, sent_at = now() WHERE id = ${r.id}`;
        } catch (err) {
          const error = (err instanceof Error ? err.message : String(err)).slice(0, 300);
          await sql`UPDATE message_recipients SET status = 'failed', error = ${error} WHERE id = ${r.id}`;
        }
      }),
    );
  }
  await sql`
    UPDATE messages SET sent_at = now(),
      status = CASE WHEN EXISTS (SELECT 1 FROM message_recipients WHERE message_id = ${m.id} AND status = 'sent')
                    THEN 'sent' ELSE 'failed' END
    WHERE id = ${m.id}`;
}

/**
 * Sends every message whose time has come. Called after an admin sends a message, when pages that
 * show messages load, and by the cron route. Safe to run more than once at the same time.
 */
export async function sendDueMessages() {
  const due = await sql<Message[]>`
    UPDATE messages SET status = 'sending', claimed_at = now()
    WHERE id IN (
      SELECT id FROM messages
      WHERE (status = 'scheduled' AND send_at <= now())
         OR (status = 'sending' AND claimed_at < now() - interval '15 minutes')
      ORDER BY send_at LIMIT 20
      FOR UPDATE SKIP LOCKED)
    RETURNING *`;
  for (const m of due) {
    await deliver(m).catch(async (err) => {
      console.error(`Sending message ${m.id} failed`, err);
      await sql`UPDATE messages SET status = 'failed' WHERE id = ${m.id}`;
    });
  }
  return due.length;
}

// Automated follow-ups. `days` means something different for each trigger (`daysLabel`); each
// occasion is sent once (see follow_up_log). A rule only reaches people for occasions from the day
// it was created, so turning one on doesn't message everyone about things long past.
export const FOLLOW_UPS = {
  new_member: {
    label: "Welcome a new member",
    daysLabel: "Days after they are registered",
    fields: "",
    subject: "Welcome to {church}",
    body: "{church}: Welcome, {first_name}! We're so glad you've joined us. If there is anything we can do for you, just reply to this message.",
  },
  birthday: {
    label: "Birthday wishes",
    daysLabel: "Days before the birthday (0 = on the day)",
    fields: "{date}, {years}",
    subject: "Happy birthday, {first_name}!",
    body: "{church}: Happy birthday, {first_name}! May God bless you richly in the year ahead.",
  },
  anniversary: {
    label: "Wedding anniversary",
    daysLabel: "Days before the anniversary (0 = on the day)",
    fields: "{date}, {years}",
    subject: "Happy anniversary, {first_name}!",
    body: "{church}: Happy wedding anniversary, {first_name}! We thank God for your {years} years together.",
  },
  cell_absence: {
    label: "Missed cell group meetings",
    daysLabel: "Meetings missed in a row",
    fields: "{group}",
    subject: "We missed you at {group}",
    body: "{church}: Hi {first_name}, we've missed you at {group}. We hope all is well. Is there anything we can pray with you about?",
  },
  event_reminder: {
    label: "Event reminder (to everyone registered)",
    daysLabel: "Days before the event",
    fields: "{event}, {when}, {place}",
    subject: "Reminder: {event}",
    body: "{church}: Hi {first_name}, a reminder that {event} is on {when} at {place}. See you there!",
  },
  event_attended: {
    label: "Thank you after an event (to everyone who came)",
    daysLabel: "Days after the event",
    fields: "{event}",
    subject: "Thank you for coming to {event}",
    body: "{church}: Thank you for coming to {event}, {first_name}! It was a joy to have you with us.",
  },
  volunteer_reminder: {
    label: "Volunteer serving reminder",
    daysLabel: "Days before they serve",
    fields: "{team}, {position}, {when}",
    subject: "You're serving {when}",
    body: "{church}: Hi {first_name}, a reminder that you're serving with {team} ({position}) on {when}. Thank you for serving!",
  },
} as const;
export type FollowUpTrigger = keyof typeof FOLLOW_UPS;
export const isTrigger = (t: string): t is FollowUpTrigger => t in FOLLOW_UPS;

/** "Sun 14 Mar at 09:00", or "Sun 14 Mar, 09:00–11:00" with an end time. */
export const whenText = (date: string, start: string | null, end: string | null = null) =>
  end ? [shortDate(date), timeRange(start, end)].join(", ") : start ? `${shortDate(date)} at ${start}` : shortDate(date);

type Occasion = { ref: string; audience: string; vars: Record<string, string>; shiftId?: number };

/** Everyone a rule should reach today, each with a ref naming the occasion. */
async function occasions(rule: FollowUpRule): Promise<Occasion[]> {
  const now = today();
  const since = dayOf(rule.created_at);
  switch (rule.trigger as FollowUpTrigger) {
    case "new_member": {
      const rows = await sql<{ id: number }[]>`
        SELECT id FROM members WHERE status = 'active' AND created_at >= ${rule.created_at}
          AND created_at <= now() - make_interval(days => ${rule.days})`;
      return rows.map((r) => ({ ref: `m${r.id}`, audience: `member:${r.id}`, vars: {} }));
    }
    case "birthday":
    case "anniversary": {
      const column = rule.trigger === "birthday" ? "date_of_birth" : "wedding_date";
      const rows = await sql<{ id: number; date: string }[]>`
        SELECT id, ${sql(column)} AS date FROM members WHERE status = 'active' AND ${sql(column)} IS NOT NULL`;
      return rows.flatMap((r) => {
        const days = daysUntilNext(r.date);
        if (days > rule.days) return [];
        const on = addDays(now, days);
        const years = String(yearsSince(r.date) + (days === 0 ? 0 : 1));
        return [{ ref: `m${r.id}:${on.slice(0, 4)}`, audience: `member:${r.id}`, vars: { date: dateLabel(on), years } }];
      });
    }
    case "cell_absence": {
      // Members who missed each of their group's last N meetings. The ref is the last meeting they
      // did come to, so they hear from us once per absence rather than after every meeting.
      const n = Math.max(1, rule.days);
      const rows = await sql<{ id: number; group_name: string; last_came: number }[]>`
        SELECT m.id, g.name AS group_name,
          COALESCE((SELECT max(a.meeting_id) FROM cell_attendance a JOIN cell_meetings c ON c.id = a.meeting_id
                    WHERE a.member_id = m.id AND c.cell_group_id = g.id), 0) AS last_came
        FROM members m JOIN cell_groups g ON g.id = m.cell_group_id
        JOIN LATERAL (
          SELECT array_agg(id) AS ids, max(created_at) AS newest FROM (
            SELECT id, created_at FROM cell_meetings c WHERE c.cell_group_id = g.id ORDER BY met_on DESC LIMIT ${n}
          ) x
        ) recent ON true
        WHERE m.status = 'active' AND cardinality(recent.ids) = ${n} AND recent.newest >= ${rule.created_at}
          AND NOT EXISTS (SELECT 1 FROM cell_attendance a WHERE a.member_id = m.id AND a.meeting_id = ANY(recent.ids))`;
      return rows.map((r) => ({ ref: `m${r.id}:${r.last_came}`, audience: `member:${r.id}`, vars: { group: r.group_name } }));
    }
    case "event_reminder": {
      const { churchName } = await getSettings();
      const rows = await sql<{ id: number; title: string; starts_on: string; start_time: string | null; end_time: string | null; place: string | null }[]>`
        SELECT r.id, e.title, e.starts_on, e.start_time, e.end_time, COALESCE(f.name, e.location) AS place
        FROM event_registrations r JOIN events e ON e.id = r.event_id LEFT JOIN facilities f ON f.id = e.facility_id
        WHERE e.starts_on BETWEEN ${now} AND ${addDays(now, rule.days)}`;
      return rows.map((r) => ({
        ref: `r${r.id}`,
        audience: `registration:${r.id}`,
        vars: { event: r.title, when: whenText(r.starts_on, r.start_time, r.end_time), place: r.place ?? churchName },
      }));
    }
    case "event_attended": {
      const rows = await sql<{ id: number; title: string }[]>`
        SELECT r.id, e.title FROM event_registrations r JOIN events e ON e.id = r.event_id
        WHERE r.attended AND e.ends_on <= ${addDays(now, -rule.days)} AND e.ends_on >= ${since}`;
      return rows.map((r) => ({ ref: `r${r.id}`, audience: `registration:${r.id}`, vars: { event: r.title } }));
    }
    case "volunteer_reminder": {
      const rows = await sql<(ShiftText & { id: number; member_id: number })[]>`
        SELECT s.id, s.member_id, s.serves_on, s.start_time, s.position, t.name AS team
        FROM volunteer_shifts s JOIN ministry_teams t ON t.id = s.team_id
        WHERE s.status = 'scheduled' AND s.reminded_at IS NULL AND s.serves_on BETWEEN ${now} AND ${addDays(now, rule.days)}`;
      return rows.map((r) => ({ ref: `s${r.id}`, audience: `member:${r.member_id}`, vars: shiftVars(r), shiftId: r.id }));
    }
    default:
      return [];
  }
}

type ShiftText = { serves_on: string; start_time: string | null; position: string | null; team: string };

export function shiftVars(s: ShiftText) {
  return { team: s.team, position: s.position ?? "volunteer", when: whenText(s.serves_on, s.start_time) };
}

/** Queues the messages every active follow-up rule calls for today. Returns how many. */
export async function runFollowUps() {
  const rules = await sql<FollowUpRule[]>`SELECT * FROM follow_up_rules WHERE active ORDER BY id`;
  const { churchName } = await getSettings();
  let queued = 0;
  for (const rule of rules) {
    const done = new Set((await sql<{ ref: string }[]>`SELECT ref FROM follow_up_log WHERE rule_id = ${rule.id}`).map((r) => r.ref));
    for (const o of await occasions(rule)) {
      if (done.has(o.ref)) continue;
      // Claim the occasion first, so two runs at the same moment can't both send it.
      const claimed = await sql`INSERT INTO follow_up_log (rule_id, ref) VALUES (${rule.id}, ${o.ref}) ON CONFLICT DO NOTHING`;
      if (!claimed.count) continue;
      const vars = { church: churchName, ...o.vars };
      // Someone without a phone gets an SMS follow-up by email instead, and the other way round.
      const person = (await resolveAudience(o.audience))?.people[0];
      const channel = rule.channel === "sms"
        ? (person?.phone || !person?.email ? "sms" : "email")
        : (person?.email || !person?.phone ? "email" : "sms");
      const id = await queueMessage({
        channel,
        audience: o.audience,
        subject: rule.subject && fill(rule.subject, vars),
        body: fill(rule.body, vars),
        kind: rule.trigger.endsWith("reminder") ? "reminder" : "follow-up",
        createdBy: `Follow-up: ${rule.name}`,
      });
      await sql`UPDATE follow_up_log SET message_id = ${id} WHERE rule_id = ${rule.id} AND ref = ${o.ref}`;
      if (o.shiftId) await sql`UPDATE volunteer_shifts SET reminded_at = now() WHERE id = ${o.shiftId}`;
      if (id) queued++;
    }
  }
  return queued;
}

/** Everything the app does by itself: follow-ups due today, then any messages due to go out. */
export async function runMessaging() {
  const followUps = await runFollowUps();
  const sent = await sendDueMessages();
  return { followUps, sent };
}
