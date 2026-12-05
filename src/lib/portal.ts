import "server-only";
import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { sql, type Bereavement, type Member } from "./db";
import { dateLabel, money } from "./format";
import { getSettings, welfareName } from "./settings";

// Members sign in to their own portal (/m/<portal token>) with a PIN. Kept apart from admin sessions.
const COOKIE = "welfare_member";
const SESSION_HOURS = 12;
export const PIN_PATTERN = /^\d{4,6}$/;
export const MAX_PIN_FAILURES = 5;

/** Locked for a while after too many wrong PINs or setup codes. */
export function isLocked(member: Pick<Member, "pin_locked_until">) {
  return member.pin_locked_until !== null && member.pin_locked_until > new Date();
}

export async function memberByToken(token: string) {
  const [member] = await sql<Member[]>`
    SELECT * FROM members WHERE portal_token = ${token} AND status != 'deceased'`;
  return member;
}

export async function startMemberSession(memberId: number) {
  const token = crypto.randomBytes(32).toString("hex");
  const expires = new Date(Date.now() + SESSION_HOURS * 3600_000);
  await sql`DELETE FROM member_sessions WHERE expires_at < now()`;
  await sql`INSERT INTO member_sessions (token, member_id, expires_at) VALUES (${token}, ${memberId}, ${expires})`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    expires,
    path: "/m",
  });
}

export async function endMemberSession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value;
  if (token) await sql`DELETE FROM member_sessions WHERE token = ${token}`;
  store.delete({ name: COOKIE, path: "/m" });
}

/** The member whose portal this is, if the visitor has signed in to it with their PIN. */
export async function getPortalMember(portalToken: string) {
  const session = (await cookies()).get(COOKIE)?.value;
  if (!session) return null;
  const [member] = await sql<Member[]>`
    SELECT m.* FROM member_sessions s JOIN members m ON m.id = s.member_id
    WHERE s.token = ${session} AND s.expires_at > now()
      AND m.portal_token = ${portalToken} AND m.status != 'deceased'`;
  return member ?? null;
}

/** Use at the top of every portal server action. */
export async function requirePortalMember(portalToken: string) {
  const member = await getPortalMember(portalToken);
  if (!member) redirect(`/m/${portalToken}`);
  return member;
}

/** Address the app is reached at, for QR codes and payment return links. */
export async function baseUrl() {
  const { appUrl } = await getSettings();
  if (appUrl) return appUrl.match(/^https?:\/\/[^\s/?#]+/)?.[0] ?? appUrl.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

/** The text an admin sends a member with their portal link (and setup code, until they've made a PIN). */
export async function inviteMessage(member: Pick<Member, "full_name" | "setup_code">, url: string) {
  const { churchName } = await getSettings();
  const first = member.full_name.split(" ")[0];
  return member.setup_code
    ? `${welfareName(churchName)}: Hi ${first}, here is your member page: ${url} Your setup code is ${member.setup_code}. Open the link and enter the code to create your PIN.`
    : `${welfareName(churchName)}: Hi ${first}, here is your member page: ${url} Open it and enter your PIN to see your contributions and pay.`;
}

/** The text an admin sends a member about their bereavement report, for its current status. */
export async function bereavementMessage(
  member: Pick<Member, "full_name">,
  c: Pick<Bereavement, "deceased_name" | "status" | "reject_reason" | "paid_on" | "paid_amount">,
  url: string,
) {
  const { churchName, currency } = await getSettings();
  const hi = `${welfareName(churchName)}: Hi ${member.full_name.split(" ")[0]},`;
  switch (c.status) {
    case "approved":
      return `${hi} we are sorry for your loss. Your report about ${c.deceased_name} has been approved and the welfare committee will support you. Details: ${url}`;
    case "paid":
      return `${hi} the welfare support of ${money(c.paid_amount ?? 0, currency)} for ${c.deceased_name} was paid on ${dateLabel(c.paid_on!)}. Details: ${url}`;
    case "rejected":
      return `${hi} your report about ${c.deceased_name} could not be approved${c.reject_reason ? `: ${c.reject_reason}` : "."} Please contact the welfare committee.`;
    default:
      return null;
  }
}

/**
 * The international number without "+" (e.g. 251911234567), or "" if it can't be worked out: the
 * number as given if it starts with + (or 00), otherwise a leading 0 swapped for the country code.
 */
export function intlNumber(phone: string | null, countryCode: string) {
  const raw = phone?.trim() ?? "";
  const digits = raw.replace(/\D/g, "");
  return raw.startsWith("+")
    ? digits
    : digits.startsWith("00")
      ? digits.slice(2)
      : countryCode && digits.startsWith("0")
        ? countryCode + digits.slice(1)
        : "";
}

/** sms: and WhatsApp links that open the admin's own messaging app with the message filled in. */
export async function shareLinks(phone: string | null, message: string) {
  const text = encodeURIComponent(message);
  const raw = phone?.trim() ?? "";
  const { countryCode } = await getSettings();
  return {
    sms: raw ? `sms:${raw.replace(/[^\d+]/g, "")}?&body=${text}` : null,
    whatsapp: `https://wa.me/${intlNumber(raw, countryCode)}?text=${text}`,
  };
}

export function qrSvg(url: string) {
  return QRCode.toString(url, { type: "svg", margin: 1, errorCorrectionLevel: "M" });
}
