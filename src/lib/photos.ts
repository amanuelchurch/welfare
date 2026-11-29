import "server-only";
import { sql } from "./db";

// Profile photos are resized to a small square in the browser before upload, so they stay tiny;
// this limit only stops something unexpected.
const MAX_BYTES = 1_000_000;

// The first bytes of each image format we accept, so a renamed non-image file is refused.
const FORMATS: { type: string; matches: (b: Buffer) => boolean }[] = [
  { type: "image/jpeg", matches: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { type: "image/png", matches: (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  { type: "image/webp", matches: (b) => b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP" },
];

/** Checks the "photo" file in a form; returns the image, or a message saying what's wrong. */
export async function readPhoto(form: FormData): Promise<{ bytes: Buffer; type: string } | string> {
  const file = form.get("photo");
  if (!(file instanceof File) || file.size === 0) return "Choose a photo to upload.";
  if (file.size > MAX_BYTES) return "That photo is too large. Please choose a smaller one.";
  const bytes = Buffer.from(await file.arrayBuffer());
  const format = FORMATS.find((f) => f.matches(bytes));
  return format ? { bytes, type: format.type } : "That file isn't a JPG, PNG or WebP picture.";
}

export async function savePhoto(memberId: number, photo: { bytes: Buffer; type: string }) {
  await sql`
    INSERT INTO member_photos (member_id, image, content_type) VALUES (${memberId}, ${photo.bytes}, ${photo.type})
    ON CONFLICT (member_id) DO UPDATE SET image = excluded.image, content_type = excluded.content_type, updated_at = now()`;
}

export async function deletePhoto(memberId: number) {
  await sql`DELETE FROM member_photos WHERE member_id = ${memberId}`;
}

/** The address of a member's photo, or null if they have none. The version makes browsers fetch a new photo. */
export async function photoUrl(member: { id: number; portal_token: string }) {
  const [row] = await sql<{ v: number }[]>`
    SELECT extract(epoch FROM updated_at)::int AS v FROM member_photos WHERE member_id = ${member.id}`;
  return row ? photoPath(member.portal_token, row.v) : null;
}

export function photoPath(portalToken: string, version: number) {
  return `/m/${portalToken}/photo?v=${version}`;
}
