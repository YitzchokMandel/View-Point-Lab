import { and, desc, eq } from "drizzle-orm";
import type Stripe from "stripe";
import { isPaidPlan, PLANS } from "@/config/plans";
import type { Db } from "@/db";
import { purchase, stripeEvent, subscription } from "@/db/schema";

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

const DAY = 24 * 60 * 60 * 1000;
const fromUnix = (seconds: number | null | undefined) => (seconds ? new Date(seconds * 1000) : null);
const idOf = (value: string | { id: string } | null) =>
  typeof value === "string" ? value : (value?.id ?? null);

/**
 * Applies one signature-checked Stripe event. This is the only code that
 * grants or removes paid access. A repeated event changes nothing.
 */
export async function handleStripeEvent(
  event: Stripe.Event,
  db: Db,
  fetchSubscription: (id: string) => Promise<Stripe.Subscription>,
): Promise<void> {
  const change = await prepare(event, fetchSubscription);
  if (!change) return;
  db.transaction((tx) => {
    const { changes } = tx
      .insert(stripeEvent)
      .values({ id: event.id, processedAt: new Date() })
      .onConflictDoNothing()
      .run();
    if (changes > 0) change(tx);
  });
}

async function prepare(
  event: Stripe.Event,
  fetchSubscription: (id: string) => Promise<Stripe.Subscription>,
): Promise<((tx: Tx) => void) | null> {
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded": {
      const session = event.data.object;
      if (session.mode !== "payment" || session.payment_status !== "paid") return null;
      return (tx) => recordPurchase(tx, session, event.created);
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      // Events can arrive out of order, so ask Stripe for the current state.
      const current = await fetchSubscription(event.data.object.id);
      return (tx) => saveSubscription(tx, current);
    }
    case "charge.refunded": {
      const charge = event.data.object;
      const paymentIntentId = idOf(charge.payment_intent);
      if (!charge.refunded || !paymentIntentId) return null; // Partial refunds keep access.
      return (tx) => {
        tx.update(purchase)
          .set({ refunded: true })
          .where(eq(purchase.paymentIntentId, paymentIntentId))
          .run();
      };
    }
    default:
      return null;
  }
}

function recordPurchase(tx: Tx, session: Stripe.Checkout.Session, created: number) {
  const { userId, plan } = session.metadata ?? {};
  if (!userId || !isPaidPlan(plan)) return;

  const days = PLANS[plan].oneTimeDays;
  const paidAt = new Date(created * 1000);
  let expiresAt: Date | null = null;
  if (days !== null) {
    // Buying another pass early adds to the time left instead of wasting it.
    const latest = tx
      .select({ expiresAt: purchase.expiresAt })
      .from(purchase)
      .where(and(eq(purchase.userId, userId), eq(purchase.plan, plan), eq(purchase.refunded, false)))
      .orderBy(desc(purchase.expiresAt))
      .get();
    const start = Math.max(paidAt.getTime(), latest?.expiresAt?.getTime() ?? 0);
    expiresAt = new Date(start + days * DAY);
  }

  tx.insert(purchase)
    .values({
      id: session.id,
      userId,
      plan,
      paymentIntentId: idOf(session.payment_intent),
      expiresAt,
      createdAt: paidAt,
    })
    .onConflictDoNothing()
    .run();
}

function saveSubscription(tx: Tx, sub: Stripe.Subscription) {
  const { userId, plan } = sub.metadata;
  if (!userId || !isPaidPlan(plan)) return;

  const currentPeriodEnd = fromUnix(sub.items.data[0]?.current_period_end);
  const values = {
    plan,
    status: sub.status,
    currentPeriodEnd,
    cancelAt: fromUnix(sub.cancel_at) ?? (sub.cancel_at_period_end ? currentPeriodEnd : null),
  };
  tx.insert(subscription)
    .values({ id: sub.id, userId, ...values })
    .onConflictDoUpdate({ target: subscription.id, set: values })
    .run();
}
