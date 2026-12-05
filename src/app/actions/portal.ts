"use server";

import crypto from "node:crypto";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "@/lib/db";
import { hashPassword, verifyPassword } from "@/lib/auth";
import { getSettings, welfareName } from "@/lib/settings";
import { addMonths, currentPeriod, optDate, periodLabel, str } from "@/lib/format";
import { paidByPeriod, unpaidMonths } from "@/lib/dues";
import {
  baseUrl,
  endMemberSession,
  isLocked,
  MAX_PIN_FAILURES,
  memberByToken,
  PIN_PATTERN,
  requirePortalMember,
  startMemberSession,
} from "@/lib/portal";
import { encodeMonths, getStripe, stripeCurrency, toMinorUnits } from "@/lib/stripe";
import { deletePhoto, readPhoto, savePhoto } from "@/lib/photos";
import { eventCheckoutUrl, registeredPeople, registrationClosed } from "@/lib/events";
import type { ChurchEvent } from "@/lib/db";

const fail = (back: string, msg: string) => redirect(`${back}?error=${encodeURIComponent(msg)}`);

export async function unlockPortal(token: string, form: FormData) {
  const member = await memberByToken(token);
  if (!member) notFound();
  const back = `/m/${token}`;
  if (isLocked(member)) fail(back, "Too many wrong PINs. Try again in 15 minutes, or ask the welfare admin.");
  if (!member.pin_hash) redirect(back);

  if (!verifyPassword(str(form, "pin"), member.pin_hash!)) {
    await recordFailure(member.id);
    fail(back, "Wrong PIN.");
  }
  await sql`UPDATE members SET pin_failures = 0, pin_locked_until = NULL WHERE id = ${member.id}`;
  await startMemberSession(member.id);
  redirect(back);
}

/** First visit: the member proves it's them with the setup code the admin sent, and chooses a PIN. */
export async function createPin(token: string, form: FormData) {
  const member = await memberByToken(token);
  if (!member) notFound();
  const back = `/m/${token}`;
  if (member.pin_hash || !member.setup_code) redirect(back);
  if (isLocked(member)) fail(back, "Too many wrong codes. Try again in 15 minutes, or ask the welfare admin.");

  const pin = str(form, "pin");
  if (!PIN_PATTERN.test(pin)) fail(back, "Your PIN must be 4 to 6 digits.");
  if (pin !== str(form, "pin2")) fail(back, "The two PINs don't match.");

  const normalize = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const given = Buffer.from(normalize(str(form, "code")));
  const expected = Buffer.from(normalize(member.setup_code!));
  if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) {
    await recordFailure(member.id);
    fail(back, "That setup code is not right. Check the message from the welfare admin.");
  }
  await sql`
    UPDATE members SET pin_hash = ${hashPassword(pin)}, setup_code = NULL, pin_failures = 0, pin_locked_until = NULL
    WHERE id = ${member.id}`;
  await startMemberSession(member.id);
  redirect(`${back}?saved=${encodeURIComponent("Your PIN is set. Use it next time you open this page.")}`);
}

/** Counts a wrong PIN or setup code; enough in a row locks the portal for 15 minutes. */
async function recordFailure(memberId: number) {
  await sql`
    UPDATE members SET
      pin_locked_until = CASE WHEN pin_failures + 1 >= ${MAX_PIN_FAILURES} THEN now() + interval '15 minutes' END,
      pin_failures = CASE WHEN pin_failures + 1 >= ${MAX_PIN_FAILURES} THEN 0 ELSE pin_failures + 1 END
    WHERE id = ${memberId}`;
}

export async function lockPortal(token: string) {
  await endMemberSession();
  redirect(`/m/${token}`);
}

/** Sends the member to Stripe Checkout for their oldest unpaid months (paying ahead if nothing is owed). */
export async function startCheckout(token: string, form: FormData) {
  const member = await requirePortalMember(token);
  const back = `/m/${token}`;
  const stripe = getStripe();
  const currency = await stripeCurrency();
  if (!stripe || !currency) fail(back, "Online payment isn't available yet. Please pay the welfare treasurer.");

  const count = Math.max(1, Math.min(12, Number(str(form, "months")) || 1));
  const months = unpaidMonths(member, await paidByPeriod(member.id), addMonths(currentPeriod(), 12)).slice(0, count);
  if (months.length === 0) fail(back, "There is nothing to pay.");

  const { churchName } = await getSettings();
  const base = await baseUrl();
  const session = await stripe!.checkout.sessions
    .create({
      mode: "payment",
      line_items: months.map((m) => ({
        quantity: 1,
        price_data: {
          currency: currency!,
          unit_amount: toMinorUnits(m.short, currency!),
          product_data: { name: `${welfareName(churchName)} contribution – ${periodLabel(m.period)}` },
        },
      })),
      customer_email: member.email ?? undefined,
      metadata: { member_id: String(member.id), months: encodeMonths(months) },
      success_url: `${base}/m/${token}?checkout={CHECKOUT_SESSION_ID}`,
      cancel_url: `${base}/m/${token}?error=${encodeURIComponent("Payment cancelled.")}`,
    })
    .catch((err) => {
      console.error("Stripe checkout failed", err);
      return null;
    });
  if (!session?.url) fail(back, "Online payment couldn't be started. Please try again later.");
  redirect(session!.url!);
}

export async function submitSignup(form: FormData) {
  const s = {
    full_name: str(form, "full_name"),
    gender: str(form, "gender") || null,
    phone: str(form, "phone") || null,
    email: str(form, "email") || null,
    address: str(form, "address") || null,
  };
  const pin = str(form, "pin");
  const error = !s.full_name
    ? "Full name is required."
    : !s.phone
      ? "Phone number is required."
      : !PIN_PATTERN.test(pin)
        ? "Your PIN must be 4 to 6 digits."
        : pin !== str(form, "pin2")
          ? "The two PINs don't match."
          : null;
  if (error) fail("/join", error);
  await sql`INSERT INTO signups ${sql({ ...s, pin_hash: hashPassword(pin) })}`;
  revalidatePath("/", "layout");
  redirect("/join?done=1");
}

/** A member tells the welfare committee about a death; it waits for an admin to approve it. */
export async function reportBereavement(token: string, form: FormData) {
  const member = await requirePortalMember(token);
  const back = `/m/${token}`;
  if (!member.in_welfare) fail(back, "Bereavement support is for members of the welfare scheme.");
  const report = {
    member_id: member.id,
    deceased_name: str(form, "deceased_name"),
    relationship: str(form, "relationship"),
    date_of_death: str(form, "date_of_death"),
    notes: str(form, "notes") || null,
    status: "pending",
    reported_by_member: true,
  };
  if (!report.deceased_name) fail(back, "Please enter the name of the person who died.");
  if (!report.relationship) fail(back, "Please enter their relationship to you.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(report.date_of_death)) fail(back, "Please enter the date of death.");
  await sql`INSERT INTO bereavements ${sql(report)}`;
  revalidatePath("/", "layout");
  redirect(`${back}?saved=${encodeURIComponent("We are sorry for your loss. Your report was sent to the welfare committee.")}#bereavements`);
}

export async function uploadMyPhoto(token: string, form: FormData) {
  const member = await requirePortalMember(token);
  const photo = await readPhoto(form);
  if (typeof photo === "string") return fail(`/m/${token}`, photo);
  await savePhoto(member.id, photo);
  redirect(`/m/${token}?saved=${encodeURIComponent("Your photo was updated.")}`);
}

export async function removeMyPhoto(token: string) {
  const member = await requirePortalMember(token);
  await deletePhoto(member.id);
  redirect(`/m/${token}?saved=${encodeURIComponent("Your photo was removed.")}`);
}

/** A church member outside the welfare scheme asks to join it; an admin approves the request. */
export async function requestWelfareEnrolment(token: string) {
  const member = await requirePortalMember(token);
  await sql`UPDATE members SET welfare_requested_at = now() WHERE id = ${member.id} AND NOT in_welfare`;
  revalidatePath("/", "layout");
  redirect(`/m/${token}?saved=${encodeURIComponent("Thank you! Your request to join the welfare scheme was sent.")}#welfare`);
}

export async function cancelWelfareRequest(token: string) {
  const member = await requirePortalMember(token);
  await sql`UPDATE members SET welfare_requested_at = NULL WHERE id = ${member.id}`;
  revalidatePath("/", "layout");
  redirect(`/m/${token}?saved=${encodeURIComponent("Your request was withdrawn.")}#welfare`);
}

/** Members keep their own contact details up to date from the portal. */
export async function updateMyDetails(token: string, form: FormData) {
  const member = await requirePortalMember(token);
  const details = {
    phone: str(form, "phone") || null,
    email: str(form, "email") || null,
    address: str(form, "address") || null,
    occupation: str(form, "occupation") || null,
    date_of_birth: optDate(form, "date_of_birth"),
    emergency_name: str(form, "emergency_name") || null,
    emergency_phone: str(form, "emergency_phone") || null,
  };
  await sql`UPDATE members SET ${sql(details)} WHERE id = ${member.id}`;
  revalidatePath("/members");
  redirect(`/m/${token}?saved=${encodeURIComponent("Your details were saved. Thank you!")}#details`);
}

/** A member registers themselves (and anyone coming with them) for an event from their portal. */
export async function registerMeForEvent(token: string, eventId: number, form: FormData) {
  const member = await requirePortalMember(token);
  const back = `/m/${token}`;
  const [event] = await sql<ChurchEvent[]>`SELECT * FROM events WHERE id = ${eventId}`;
  if (!event) redirect(back);
  const people = Math.max(1, Math.min(20, Math.floor(Number(str(form, "people")) || 1)));
  const closed = registrationClosed(event, await registeredPeople(eventId), people);
  if (closed) fail(`${back}#events`, closed);
  const amountDue = Math.round(event.fee * people * 100) / 100;
  const [created] = await sql<{ id: number }[]>`
    INSERT INTO event_registrations (event_id, member_id, full_name, people, amount_due, source)
    VALUES (${eventId}, ${member.id}, ${member.full_name}, ${people}, ${amountDue}, 'portal')
    ON CONFLICT (event_id, member_id) WHERE member_id IS NOT NULL DO NOTHING
    RETURNING id`;
  revalidatePath(`/events/${eventId}`);
  if (created && amountDue > 0) {
    const url = await eventCheckoutUrl(created.id, back);
    if (url) redirect(url);
  }
  redirect(`${back}?saved=${encodeURIComponent(`You're registered for ${event.title}.`)}#events`);
}

export async function cancelMyRegistration(token: string, registrationId: number) {
  const member = await requirePortalMember(token);
  // Once something is paid, the church office handles it (and any refund).
  await sql`
    DELETE FROM event_registrations WHERE id = ${registrationId} AND member_id = ${member.id} AND amount_paid = 0`;
  revalidatePath("/events", "layout");
  redirect(`/m/${token}?saved=${encodeURIComponent("Your registration was cancelled.")}#events`);
}

export async function payMyRegistration(token: string, registrationId: number) {
  const member = await requirePortalMember(token);
  const [mine] = await sql`SELECT 1 FROM event_registrations WHERE id = ${registrationId} AND member_id = ${member.id}`;
  const url = mine ? await eventCheckoutUrl(registrationId, `/m/${token}`) : null;
  if (!url) fail(`/m/${token}`, "Online payment couldn't be started. Please pay at the church office.");
  redirect(url!);
}
