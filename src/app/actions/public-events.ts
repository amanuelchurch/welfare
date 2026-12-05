"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql, type ChurchEvent } from "@/lib/db";
import { str } from "@/lib/format";
import { eventCheckoutUrl, registeredPeople, registrationClosed } from "@/lib/events";

// The public registration page (/e/<token>): anyone with the link can register, members or not.
// No admin sign-in here, so nothing beyond registering for this one event is possible.

const fail = (back: string, msg: string): never => redirect(`${back}?error=${encodeURIComponent(msg)}`);

export async function registerForEvent(token: string, form: FormData) {
  const [event] = await sql<ChurchEvent[]>`SELECT * FROM events WHERE public_token = ${token}`;
  if (!event) notFound();
  const back = `/e/${token}`;
  const people = Math.max(1, Math.min(20, Math.floor(Number(str(form, "people")) || 1)));
  const r = {
    event_id: event.id,
    full_name: str(form, "full_name").slice(0, 200),
    phone: str(form, "phone").slice(0, 50) || null,
    email: str(form, "email").slice(0, 200) || null,
    people,
    amount_due: Math.round(event.fee * people * 100) / 100,
    source: "public",
  };
  if (!r.full_name) fail(back, "Please enter your name.");
  if (!r.phone && !r.email) fail(back, "Please give a phone number or email so we can reach you.");
  const closed = registrationClosed(event, await registeredPeople(event.id), people);
  if (closed) fail(back, closed);

  const [created] = await sql<{ id: number }[]>`INSERT INTO event_registrations ${sql(r)} RETURNING id`;
  revalidatePath(`/events/${event.id}`);
  if (r.amount_due > 0) {
    const url = await eventCheckoutUrl(created.id, back);
    if (url) redirect(url);
  }
  redirect(`${back}?done=${r.amount_due > 0 ? "unpaid" : "1"}`);
}
