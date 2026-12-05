"use server";

import { redirect } from "next/navigation";
import type postgres from "postgres";
import { revalidatePath } from "next/cache";
import { sql, newPortalToken, newSetupCode, type Signup } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { num, optDate, parseTags, str, today } from "@/lib/format";
import { deletePhoto, readPhoto, savePhoto } from "@/lib/photos";
import { FAMILY_ROLES } from "@/lib/church";

const STATUSES = ["active", "inactive", "deceased"];

function readMember(form: FormData, back: string) {
  const inWelfare = form.get("in_welfare") === "on";
  const cellGroup = Number(str(form, "cell_group_id")) || null;
  const m = {
    member_no: str(form, "member_no") || null,
    full_name: str(form, "full_name"),
    gender: str(form, "gender") || null,
    phone: str(form, "phone") || null,
    email: str(form, "email") || null,
    address: str(form, "address") || null,
    join_date: str(form, "join_date"),
    // Members outside the welfare scheme owe nothing, which keeps them out of dues tracking.
    in_welfare: inWelfare,
    monthly_dues: inWelfare ? num(form, "monthly_dues") : 0,
    ...(inWelfare && { welfare_requested_at: null }), // enrolling answers any request from the portal
    status: str(form, "status") || "active",
    notes: str(form, "notes") || null,
    date_of_birth: optDate(form, "date_of_birth"),
    marital_status: str(form, "marital_status") || null,
    wedding_date: optDate(form, "wedding_date"),
    occupation: str(form, "occupation") || null,
    membership_date: optDate(form, "membership_date"),
    baptism_date: optDate(form, "baptism_date"),
    previous_church: str(form, "previous_church") || null,
    emergency_name: str(form, "emergency_name") || null,
    emergency_phone: str(form, "emergency_phone") || null,
    tags: parseTags(str(form, "tags")),
    cell_group_id: cellGroup,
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
  await sql.begin(async (tx) => {
    const [gone] = await tx<{ household_id: number | null }[]>`DELETE FROM members WHERE id = ${id} RETURNING household_id`;
    if (gone?.household_id) await dropEmptyHousehold(tx, gone.household_id);
  });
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

/** Puts another member in this member's household, starting one if they don't have it yet. */
export async function addFamilyMember(id: number, form: FormData) {
  await requireUser();
  const back = `/members/${id}`;
  const otherId = Number(str(form, "member_id"));
  const role = str(form, "family_role");
  if (!otherId || otherId === id) redirect(`${back}?error=${encodeURIComponent("Choose the family member.")}#family`);
  if (!FAMILY_ROLES.includes(role)) redirect(`${back}?error=${encodeURIComponent("Choose their role in the family.")}#family`);
  await sql.begin(async (tx) => {
    const [me] = await tx<{ household_id: number | null }[]>`SELECT household_id FROM members WHERE id = ${id}`;
    let household = me?.household_id;
    if (!household) {
      [{ id: household }] = await tx<{ id: number }[]>`INSERT INTO households DEFAULT VALUES RETURNING id`;
      await tx`UPDATE members SET household_id = ${household}, family_role = COALESCE(family_role, 'Head') WHERE id = ${id}`;
    }
    const [other] = await tx<{ household_id: number | null }[]>`
      UPDATE members m SET household_id = ${household}, family_role = ${role}
      FROM members old WHERE m.id = ${otherId} AND old.id = m.id
      RETURNING old.household_id`;
    if (other?.household_id && other.household_id !== household) await dropEmptyHousehold(tx, other.household_id);
  });
  revalidatePath("/members");
  redirect(`${back}?saved=Family+member+added#family`);
}

export async function setFamilyRole(id: number, memberId: number, form: FormData) {
  await requireUser();
  const role = str(form, "family_role");
  if (FAMILY_ROLES.includes(role)) await sql`UPDATE members SET family_role = ${role} WHERE id = ${memberId}`;
  redirect(`/members/${id}?saved=Family+updated#family`);
}

/** Takes a member out of their household; a household left with one person is dissolved. */
export async function removeFromFamily(id: number, memberId: number) {
  await requireUser();
  await sql.begin(async (tx) => {
    const [old] = await tx<{ household_id: number | null }[]>`
      UPDATE members m SET household_id = NULL, family_role = NULL
      FROM members old WHERE m.id = ${memberId} AND old.id = m.id
      RETURNING old.household_id`;
    if (old?.household_id) await dropEmptyHousehold(tx, old.household_id);
  });
  revalidatePath("/members");
  redirect(`/members/${id}?saved=Removed+from+family#family`);
}

async function dropEmptyHousehold(tx: postgres.TransactionSql, household: number) {
  const left = await tx<{ id: number }[]>`SELECT id FROM members WHERE household_id = ${household}`;
  if (left.length > 1) return;
  await tx`UPDATE members SET household_id = NULL, family_role = NULL WHERE household_id = ${household}`;
  await tx`DELETE FROM households WHERE id = ${household}`;
}

/**
 * Enrols a member who asked from their portal to join the welfare scheme. Contributions are owed
 * from this month, so the join date becomes today.
 */
export async function approveWelfareRequest(id: number, form: FormData) {
  await requireUser();
  const back = "/members/signups";
  const dues = num(form, "monthly_dues");
  if (!(dues >= 0)) redirect(`${back}?error=${encodeURIComponent("Monthly contribution must be a number.")}`);
  await sql`
    UPDATE members SET in_welfare = true, monthly_dues = ${dues}, join_date = ${today()}, welfare_requested_at = NULL
    WHERE id = ${id} AND welfare_requested_at IS NOT NULL`;
  revalidatePath("/", "layout");
  redirect(`/members/${id}?saved=` + encodeURIComponent("Enrolled in the welfare scheme. Let the member know."));
}

export async function declineWelfareRequest(id: number) {
  await requireUser();
  await sql`UPDATE members SET welfare_requested_at = NULL WHERE id = ${id}`;
  revalidatePath("/", "layout");
  redirect("/members/signups?saved=Request+declined");
}
