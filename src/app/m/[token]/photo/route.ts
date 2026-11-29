import { sql } from "@/lib/db";
import { getUser } from "@/lib/auth";
import { getPortalMember } from "@/lib/portal";

// A member's photo is private: only admins and the member themself (signed in with their PIN) see it.
// It lives under /m/<token> so the member's portal sign-in cookie is sent with the request.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  if (!(await getUser()) && !(await getPortalMember(token))) return new Response("Not found", { status: 404 });

  const [photo] = await sql<{ image: Buffer; content_type: string }[]>`
    SELECT p.image, p.content_type FROM member_photos p JOIN members m ON m.id = p.member_id
    WHERE m.portal_token = ${token}`;
  if (!photo) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(photo.image), {
    headers: {
      "Content-Type": photo.content_type,
      // The URL carries a version, so a changed photo gets a new address.
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
