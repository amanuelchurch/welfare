import { runMessaging } from "@/lib/messaging";

// Sends scheduled messages and the day's automated follow-ups. Call it every 15 minutes or so with
// the header "Authorization: Bearer <CRON_SECRET>" (Vercel Cron sends that by itself).
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }
  return Response.json(await runMessaging());
}
