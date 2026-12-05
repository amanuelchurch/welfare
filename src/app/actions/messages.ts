"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { sql, type Channel } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { optDate, str, today } from "@/lib/format";
import { FOLLOW_UPS, isTrigger, queueMessage, runFollowUps, sendDueMessages } from "@/lib/messaging";

// The message goes before any #section in `back`, or the page wouldn't see it.
const flash = (back: string, key: "error" | "saved", msg: string): never => {
  const [path, section] = back.split("#");
  return redirect(`${path}?${key}=${encodeURIComponent(msg)}${section ? `#${section}` : ""}`);
};
const fail = (back: string, msg: string) => flash(back, "error", msg);
const done = (back: string, msg: string) => flash(back, "saved", msg);

function readChannel(form: FormData, back: string): Channel {
  const channel = str(form, "channel");
  if (channel !== "sms" && channel !== "email") fail(back, "Choose SMS or email.");
  return channel as Channel;
}

export async function sendMessage(form: FormData) {
  const user = await requireUser();
  const back = "/messages/new";
  const channel = readChannel(form, back);
  const body = str(form, "body");
  const subject = str(form, "subject");
  if (!body) fail(back, "Write the message.");
  if (channel === "email" && !subject) fail(back, "An email needs a subject.");

  let sendAt = new Date();
  if (str(form, "when") === "later") {
    // datetime-local gives the time without a zone; it's read on the server's clock, like today().
    sendAt = new Date(str(form, "send_at"));
    if (Number.isNaN(sendAt.getTime())) fail(back, "Choose when to send it.");
    if (sendAt.getTime() < Date.now() - 60_000) fail(back, "That time has already passed.");
  }
  const id = await queueMessage({ channel, audience: str(form, "audience"), subject, body, sendAt, createdBy: user.username });
  if (!id) fail(back, "Choose who the message is for.");
  after(sendDueMessages);
  revalidatePath("/messages", "layout");
  done(`/messages/${id}`, sendAt.getTime() > Date.now() ? "Message scheduled" : "Message is being sent");
}

export async function cancelMessage(id: number) {
  await requireUser();
  await sql`UPDATE messages SET status = 'cancelled' WHERE id = ${id} AND status = 'scheduled'`;
  revalidatePath("/messages", "layout");
  done(`/messages/${id}`, "Message cancelled");
}

export async function sendMessageNow(id: number) {
  await requireUser();
  await sql`UPDATE messages SET send_at = now() WHERE id = ${id} AND status = 'scheduled'`;
  after(sendDueMessages);
  revalidatePath("/messages", "layout");
  done(`/messages/${id}`, "Message is being sent");
}

/** Tries again for everyone it failed to reach. */
export async function retryFailed(id: number) {
  await requireUser();
  await sql.begin(async (tx) => {
    const retried = await tx`UPDATE message_recipients SET status = 'pending', error = NULL WHERE message_id = ${id} AND status = 'failed'`;
    if (retried.count) await tx`UPDATE messages SET status = 'scheduled', send_at = now() WHERE id = ${id}`;
  });
  after(sendDueMessages);
  revalidatePath("/messages", "layout");
  done(`/messages/${id}`, "Trying again");
}

/** For a message the admin sent from their own phone or email because no service is set up. */
export async function markSent(id: number) {
  await requireUser();
  await sql.begin(async (tx) => {
    await tx`UPDATE message_recipients SET status = 'sent', sent_at = now() WHERE message_id = ${id} AND status = 'pending'`;
    await tx`UPDATE messages SET status = 'sent', sent_at = now() WHERE id = ${id} AND status = 'manual'`;
  });
  revalidatePath("/", "layout");
  done(`/messages/${id}`, "Marked as sent");
}

export async function deleteMessage(id: number) {
  await requireUser();
  await sql`DELETE FROM messages WHERE id = ${id} AND status != 'sending'`;
  revalidatePath("/", "layout");
  done("/messages", "Message deleted");
}

/** Posts a notice on the member portal, and optionally sends it to every active member too. */
export async function createAnnouncement(form: FormData) {
  const user = await requireUser();
  const back = "/messages/announcements";
  const a = {
    title: str(form, "title"),
    body: str(form, "body"),
    publish_on: optDate(form, "publish_on") ?? today(),
    expires_on: optDate(form, "expires_on"),
  };
  if (!a.title || !a.body) fail(back, "The announcement needs a title and some text.");
  if (a.expires_on && a.expires_on < a.publish_on) fail(back, "It can't come down before it goes up.");
  await sql`INSERT INTO announcements ${sql(a)}`;

  const send = str(form, "send");
  if (send === "sms" || send === "email") {
    await queueMessage({
      channel: send,
      audience: "all",
      subject: a.title,
      body: send === "sms" ? `{church}: ${a.title}. ${a.body}` : a.body,
      kind: "announcement",
      createdBy: user.username,
    });
    after(sendDueMessages);
  }
  revalidatePath("/messages", "layout");
  done(back, send === "sms" || send === "email" ? "Announcement posted and sent" : "Announcement posted");
}

export async function deleteAnnouncement(id: number) {
  await requireUser();
  await sql`DELETE FROM announcements WHERE id = ${id}`;
  revalidatePath("/messages", "layout");
  done("/messages/announcements", "Announcement removed");
}

/** Creates a follow-up rule, or updates one when `id` is given. Empty wording uses the suggestion. */
export async function saveFollowUp(id: number | null, form: FormData) {
  await requireUser();
  const back = "/messages/follow-ups";
  const trigger = str(form, "trigger");
  if (!isTrigger(trigger)) return fail(back, "Choose when the message goes out.");
  const channel = readChannel(form, back);
  const days = Math.floor(Number(str(form, "days")));
  if (!(days >= 0 && days <= 365)) fail(back, "The number of days must be between 0 and 365.");
  const suggested = FOLLOW_UPS[trigger];
  const rule = {
    name: str(form, "name") || suggested.label,
    trigger,
    days,
    channel,
    subject: str(form, "subject") || suggested.subject,
    body: str(form, "body") || suggested.body,
    active: form.get("active") === "on",
  };
  if (id) await sql`UPDATE follow_up_rules SET ${sql(rule)} WHERE id = ${id}`;
  else await sql`INSERT INTO follow_up_rules ${sql(rule)}`;
  revalidatePath("/messages", "layout");
  done(back, id ? "Follow-up saved" : "Follow-up created");
}

export async function deleteFollowUp(id: number) {
  await requireUser();
  await sql`DELETE FROM follow_up_rules WHERE id = ${id}`;
  revalidatePath("/messages", "layout");
  done("/messages/follow-ups", "Follow-up deleted");
}

/** Runs the follow-ups now instead of waiting for the next scheduled run. */
export async function runFollowUpsNow() {
  await requireUser();
  const queued = await runFollowUps();
  after(sendDueMessages);
  revalidatePath("/messages", "layout");
  done("/messages/follow-ups", queued ? `${queued} follow-up ${queued === 1 ? "message" : "messages"} sent` : "Nothing is due right now");
}
