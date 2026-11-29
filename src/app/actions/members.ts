"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql, newPortalToken, newSetupCode, type Signup } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { num, str, today } from "@/lib/format";
import { deletePhoto, readPhoto, savePhoto } from "@/lib/photos";

const STATUSES = ["active", "inactive", "deceased"];

function readMember(form: FormData, back: string) {
  const m = {
    member_no: str(form, "member_no") || null,
    full_name: str(form, "full_name"),
    gender: str(form, "gender") || null,
    phone: str(form, "phone") || null,
    email: str(form, "email") || null,
    address: str(form, "address") || null,
    join_date: str(form, "join_date"),
    monthly_dues: num(form, "monthly_dues"),
    status: str(form, "status") || "active",
    notes: str(form, "notes") || null,
  };
  const error = !m.full_name
    ? "Full name is required."
    : !/^\d{4}-\d{2}-\d{2}$/.test(m.join_date)
      ? "Join date is required."
      : !(m.monthly_dues >= 0)
        ? "Monthly contribution must be a number."
        : !STATUSES.includes(m.status)
          ? "Invalid status."
          : null;
  if (error) redirect(`${back}?error=${encodeURIComponent(error)}`);
  return m;
}

async function duplicateNumber(memberNo: string | null, exceptId = 0) {
  return (
    memberNo !== null &&
    (await sql`SELECT 1 FROM members WHERE member_no = ${memberNo} AND id != ${exceptId}`).length > 0
  );
}

export async function createMember(form: FormData) {
  await requireUser();
  const m = readMember(form, "/members/new");
  if (await duplicateNumber(m.member_no)) {
    redirect("/members/new?error=" + encodeURIComponent(`Member number ${m.member_no} is already used.`));
  }
  const row = { ...m, portal_token: newPortalToken(), setup_code: newSetupCode() };
  const [created] = await sql<{ id: number }[]>`INSERT INTO members ${sql(row)} RETURNING id`;
  revalidatePath("/", "layout");
  redirect(`/members/${created.id}?saved=Member+registered`);
}

export async function updateMember(id: number, form: FormData) {
  await requireUser();
  const m = readMember(form, `/members/${id}/edit`);
  if (await duplicateNumber(m.member_no, id)) {
    redirect(`/members/${id}/edit?error=` + encodeURIComponent(`Member number ${m.member_no} is already used.`));
  }
  await sql`UPDATE members SET ${sql(m)} WHERE id = ${id}`;
  revalidatePath("/", "layout");
  redirect(`/members/${id}?saved=Changes+saved`);
}

export async function deleteMember(id: number) {
  await requireUser();
  await sql`DELETE FROM members WHERE id = ${id}`;
  revalidatePath("/", "layout");
  redirect("/members?saved=Member+deleted");
}

/** Turns a self sign-up from /join into a member, keeping the PIN they chose. */
export async function approveSignup(id: number, form: FormData) {
  await requireUser();
  const back = "/members/signups";
  const [signup] = await sql<(Signup & { pin_hash: string })[]>`SELECT * FROM signups WHERE id = ${id}`;
  if (!signup) redirect(back);
  const memberNo = str(form, "member_no") || null;
  const dues = num(form, "monthly_dues");
  const fail = (msg: string) => redirect(`${back}?error=${encodeURIComponent(msg)}`);
  if (!(dues >= 0)) fail("Monthly contribution must be a number.");
  if (await duplicateNumber(memberNo)) fail(`Member number ${memberNo} is already used.`);

  const memberId = await sql.begin(async (tx) => {
    const [created] = await tx<{ id: number }[]>`
      INSERT INTO members (member_no, full_name, gender, phone, email, address, join_date, monthly_dues, portal_token, pin_hash)
      VALUES (${memberNo}, ${signup.full_name}, ${signup.gender}, ${signup.phone}, ${signup.email}, ${signup.address},
              ${today()}, ${dues}, ${newPortalToken()}, ${signup.pin_hash})
      RETURNING id`;
    await tx`DELETE FROM signups WHERE id = ${id}`;
    return created.id;
  });
  revalidatePath("/", "layout");
  redirect(`/members/${memberId}?saved=Sign-up+approved`);
}

export async function rejectSignup(id: number) {
  await requireUser();
  await sql`DELETE FROM signups WHERE id = ${id}`;
  revalidatePath("/", "layout");
  redirect("/members/signups?saved=Sign-up+rejected");
}

/** Clears the member's PIN and issues a new setup code, so they can create a new PIN themselves. */
export async function resetMemberPin(id: number) {
  await requireUser();
  await sql.begin(async (tx) => {
    await tx`
      UPDATE members SET pin_hash = NULL, setup_code = ${newSetupCode()}, pin_failures = 0, pin_locked_until = NULL
      WHERE id = ${id}`;
    await tx`DELETE FROM member_sessions WHERE member_id = ${id}`;
  });
  redirect(`/members/${id}?saved=` + encodeURIComponent("PIN reset. Send the member their new setup code."));
}

/** Gives the member a new QR code; the old one stops working and open portal sessions end. */
export async function reissuePortalQr(id: number) {
  await requireUser();
  await sql.begin(async (tx) => {
    await tx`UPDATE members SET portal_token = ${newPortalToken()} WHERE id = ${id}`;
    await tx`DELETE FROM member_sessions WHERE member_id = ${id}`;
  });
  redirect(`/members/${id}?saved=New+QR+code+issued`);
}

export async function uploadMemberPhoto(id: number, form: FormData) {
  await requireUser();
  const photo = await readPhoto(form);
  if (typeof photo === "string") redirect(`/members/${id}?error=${encodeURIComponent(photo)}`);
  await savePhoto(id, photo);
  revalidatePath("/members");
  redirect(`/members/${id}?saved=Photo+updated`);
}

export async function removeMemberPhoto(id: number) {
  await requireUser();
  await deletePhoto(id);
  revalidatePath("/members");
  redirect(`/members/${id}?saved=Photo+removed`);
}
