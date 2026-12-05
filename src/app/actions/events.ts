"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { newPortalToken, sql } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { EVENT_KINDS } from "@/lib/church";
import { dateRange, num, optTime, str, timeRange, today } from "@/lib/format";
import { registeredPeople, roomClash } from "@/lib/events";
import type { ChurchEvent } from "@/lib/db";

// The message goes before any #section in `back`, or the page wouldn't see it.
const flash = (back: string, key: "error" | "saved", msg: string): never => {
  const [path, section] = back.split("#");
  return redirect(`${path}?${key}=${encodeURIComponent(msg)}${section ? `#${section}` : ""}`);
};
const fail = (back: string, msg: string) => flash(back, "error", msg);
const done = (back: string, msg: string) => flash(back, "saved", msg);
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

async function clashMessage(facilityId: number, slot: Parameters<typeof roomClash>[1], except: Parameters<typeof roomClash>[2]) {
  const clash = await roomClash(facilityId, slot, except);
  if (!clash) return null;
  const [room] = await sql<{ name: string }[]>`SELECT name FROM facilities WHERE id = ${facilityId}`;
  const when = [dateRange(clash.starts_on, clash.ends_on), timeRange(clash.start_time, clash.end_time)].filter(Boolean).join(", ");
  return `${room?.name ?? "That room"} is already booked for ${clash.title} (${when}).`;
}

async function readEvent(form: FormData, back: string, eventId = 0) {
  const startsOn = str(form, "starts_on");
  const capacity = str(form, "capacity");
  const e = {
    title: str(form, "title"),
    kind: str(form, "kind"),
    starts_on: startsOn,
    ends_on: str(form, "ends_on") || startsOn,
    start_time: optTime(form, "start_time"),
    end_time: optTime(form, "end_time"),
    facility_id: Number(str(form, "facility_id")) || null,
    location: str(form, "location") || null,
    description: str(form, "description") || null,
    contact_name: str(form, "contact_name") || null,
    contact_phone: str(form, "contact_phone") || null,
    registration: form.get("registration") === "on",
    capacity: capacity ? Math.floor(Number(capacity)) : null,
    fee: str(form, "fee") ? num(form, "fee") : 0,
  };
  const error = !e.title
    ? "The event needs a title."
    : !EVENT_KINDS.includes(e.kind)
      ? "Choose the kind of event."
      : !isDate(e.starts_on) || !isDate(e.ends_on)
        ? "Choose the date of the event."
        : e.ends_on < e.starts_on
          ? "The event can't end before it starts."
          : e.start_time && e.end_time && e.end_time <= e.start_time
            ? "The end time must be after the start time."
            : e.capacity !== null && !(e.capacity > 0)
              ? "The number of places must be a whole number above 0, or left empty."
              : !(e.fee >= 0)
                ? "The fee must be a number."
                : null;
  if (error) fail(back, error);
  if (e.facility_id) {
    const clash = await clashMessage(e.facility_id, e, { eventId });
    if (clash) fail(back, clash);
  }
  return e;
}

export async function createEvent(form: FormData) {
  await requireUser();
  const e = await readEvent(form, "/events/new");
  const [created] = await sql<{ id: number }[]>`
    INSERT INTO events ${sql({ ...e, public_token: newPortalToken() })} RETURNING id`;
  revalidatePath("/", "layout");
  done(`/events/${created.id}`, "Event created");
}

export async function updateEvent(id: number, form: FormData) {
  await requireUser();
  const e = await readEvent(form, `/events/${id}/edit`, id);
  await sql`UPDATE events SET ${sql(e)} WHERE id = ${id}`;
  // A new fee applies to registrations that haven't paid anything yet.
  await sql`UPDATE event_registrations SET amount_due = people * ${e.fee} WHERE event_id = ${id} AND amount_paid = 0`;
  revalidatePath("/", "layout");
  done(`/events/${id}`, "Changes saved");
}

export async function deleteEvent(id: number) {
  await requireUser();
  await sql`DELETE FROM events WHERE id = ${id}`;
  revalidatePath("/", "layout");
  done("/events", "Event deleted");
}

/** Registers a member or a guest; a walk-in is someone who turned up without registering. */
export async function addRegistration(eventId: number, form: FormData) {
  await requireUser();
  const back = `/events/${eventId}`;
  const [event] = await sql<ChurchEvent[]>`SELECT * FROM events WHERE id = ${eventId}`;
  if (!event) redirect("/events");
  const walkIn = form.get("walk_in") === "on";
  const people = Math.max(1, Math.floor(Number(str(form, "people")) || 1));
  const memberId = Number(str(form, "member_id")) || null;
  const [member] = memberId
    ? await sql<{ full_name: string; phone: string | null; email: string | null }[]>`
        SELECT full_name, phone, email FROM members WHERE id = ${memberId}`
    : [];
  const r = {
    event_id: eventId,
    member_id: member ? memberId : null,
    full_name: member?.full_name ?? str(form, "full_name"),
    phone: member ? null : str(form, "phone") || null,
    email: member ? null : str(form, "email") || null,
    people,
    amount_due: Math.round(event.fee * people * 100) / 100,
    attended: walkIn,
    source: walkIn ? "walk-in" : "admin",
  };
  if (!r.full_name) fail(back, "Choose a member or enter the guest's name.");
  // People already at the door are counted even when the event is full.
  if (!walkIn && event.capacity !== null && (await registeredPeople(eventId)) + people > event.capacity) {
    fail(back, "There aren't enough places left for that many people.");
  }
  if (r.member_id && (await sql`SELECT 1 FROM event_registrations WHERE event_id = ${eventId} AND member_id = ${r.member_id}`).length) {
    fail(back, `${r.full_name} is already registered.`);
  }
  await sql`INSERT INTO event_registrations ${sql(r)}`;
  revalidatePath(`/events/${eventId}`);
  done(`${back}#registrations`, walkIn ? `${r.full_name} checked in` : `${r.full_name} registered`);
}

export async function removeRegistration(eventId: number, registrationId: number) {
  await requireUser();
  await sql`DELETE FROM event_registrations WHERE id = ${registrationId} AND event_id = ${eventId}`;
  revalidatePath(`/events/${eventId}`);
  done(`/events/${eventId}#registrations`, "Registration removed");
}

/** Saves who came: everyone ticked is marked as attended, everyone else as not. */
export async function saveEventAttendance(eventId: number, form: FormData) {
  await requireUser();
  const present = form.getAll("present").map(Number).filter(Boolean);
  await sql`
    UPDATE event_registrations SET attended = (id = ANY(${present}::int[])) WHERE event_id = ${eventId}`;
  revalidatePath(`/events/${eventId}`);
  done(`/events/${eventId}#registrations`, `Attendance saved: ${present.length} checked in`);
}

/** Records money received for a registration (cash, transfer…). */
export async function recordEventPayment(eventId: number, form: FormData) {
  await requireUser();
  const back = `/events/${eventId}`;
  const registrationId = Number(str(form, "registration_id"));
  const amount = num(form, "amount");
  const paidOn = str(form, "paid_on") || today();
  if (!registrationId) fail(back, "Choose who paid.");
  if (!(amount > 0)) fail(back, "Enter the amount received.");
  if (!isDate(paidOn) || paidOn > today()) fail(back, "Choose the date the money was received.");
  await sql`
    UPDATE event_registrations
    SET amount_paid = amount_paid + ${amount}, paid_on = ${paidOn}, payment_method = ${str(form, "method") || null}
    WHERE id = ${registrationId} AND event_id = ${eventId}`;
  revalidatePath(`/events/${eventId}`);
  done(`${back}#payments`, "Payment recorded");
}

function readFacility(form: FormData, back: string) {
  const capacity = str(form, "capacity");
  const f = {
    name: str(form, "name"),
    capacity: capacity ? Math.floor(Number(capacity)) || null : null,
    notes: str(form, "notes") || null,
  };
  if (!f.name) fail(back, "The room needs a name.");
  return f;
}

export async function createFacility(form: FormData) {
  await requireUser();
  const f = readFacility(form, "/events/rooms");
  if ((await sql`SELECT 1 FROM facilities WHERE lower(name) = lower(${f.name})`).length) {
    fail("/events/rooms", `There is already a room called ${f.name}.`);
  }
  await sql`INSERT INTO facilities ${sql(f)}`;
  revalidatePath("/events", "layout");
  done("/events/rooms", "Room added");
}

export async function updateFacility(id: number, form: FormData) {
  await requireUser();
  const f = readFacility(form, "/events/rooms");
  if ((await sql`SELECT 1 FROM facilities WHERE lower(name) = lower(${f.name}) AND id != ${id}`).length) {
    fail("/events/rooms", `There is already a room called ${f.name}.`);
  }
  await sql`UPDATE facilities SET ${sql(f)} WHERE id = ${id}`;
  revalidatePath("/events", "layout");
  done("/events/rooms", "Room saved");
}

/** Its bookings go with it; events that used it stay on the calendar without a room. */
export async function deleteFacility(id: number) {
  await requireUser();
  await sql`DELETE FROM facilities WHERE id = ${id}`;
  revalidatePath("/events", "layout");
  done("/events/rooms", "Room deleted");
}

export async function bookRoom(form: FormData) {
  await requireUser();
  const back = "/events/rooms";
  const b = {
    facility_id: Number(str(form, "facility_id")),
    title: str(form, "title"),
    booked_on: str(form, "booked_on"),
    start_time: optTime(form, "start_time"),
    end_time: optTime(form, "end_time"),
    booked_by: str(form, "booked_by") || null,
    notes: str(form, "notes") || null,
  };
  if (!b.facility_id) fail(back, "Choose the room.");
  if (!b.title) fail(back, "Say what the room is booked for.");
  if (!isDate(b.booked_on)) fail(back, "Choose the date.");
  if (b.start_time && b.end_time && b.end_time <= b.start_time) fail(back, "The end time must be after the start time.");
  const clash = await clashMessage(
    b.facility_id,
    { starts_on: b.booked_on, ends_on: b.booked_on, start_time: b.start_time, end_time: b.end_time },
    {},
  );
  if (clash) fail(back, clash);
  await sql`INSERT INTO facility_bookings ${sql(b)}`;
  revalidatePath("/events", "layout");
  done(back, "Room booked");
}

export async function deleteBooking(id: number) {
  await requireUser();
  await sql`DELETE FROM facility_bookings WHERE id = ${id}`;
  revalidatePath("/events", "layout");
  done("/events/rooms", "Booking cancelled");
}

