import type Stripe from "stripe";
import { getStripe, recordCheckout } from "@/lib/stripe";

// Stripe calls this when a member's checkout completes. Point a webhook at /api/stripe/webhook for
// checkout.session.completed and checkout.session.async_payment_succeeded.
export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return new Response("Online payments are not configured", { status: 503 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await req.text(), req.headers.get("stripe-signature") ?? "", secret);
  } catch {
    return new Response("Invalid signature", { status: 400 });
  }
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    await recordCheckout(event.data.object);
  }
  return Response.json({ received: true });
}
