import type Stripe from "stripe";
import { db } from "@/db";
import { fail } from "@/lib/api";
import { getStripe } from "@/lib/billing";
import { handleStripeEvent } from "@/lib/stripe-events";

/** Stripe calls this after payments. Anything without Stripe's signature is refused. */
export async function POST(request: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) return fail(503, "Stripe is not set up.");

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      await request.text(),
      request.headers.get("stripe-signature") ?? "",
      secret,
    );
  } catch {
    return fail(400, "Invalid signature.");
  }

  try {
    await handleStripeEvent(event, db, (id) => stripe.subscriptions.retrieve(id));
  } catch (e) {
    // An error status makes Stripe send the event again later.
    console.error(`Stripe event ${event.id} (${event.type}) failed:`, e);
    return fail(500, "Could not process the event.");
  }
  return Response.json({ received: true });
}
