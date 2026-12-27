import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import Stripe from "stripe";
import { db } from "@/db";
import { billingCustomer, purchase, subscription } from "@/db/schema";
import { PAYMENTS_ENABLED } from "@/config/plans";
import { EVERYTHING, resolveAccess } from "./access";
import type { Session } from "./auth";

let client: Stripe | undefined;

/** Null until STRIPE_SECRET_KEY is filled in, so the rest of the site still works. */
export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return (client ??= new Stripe(key));
}

export function getAccess(userId: string) {
  if (!PAYMENTS_ENABLED) return EVERYTHING;
  return resolveAccess(
    db.select().from(subscription).where(eq(subscription.userId, userId)).all(),
    db.select().from(purchase).where(eq(purchase.userId, userId)).all(),
  );
}

/** True while Stripe could still charge for an existing subscription. */
export function hasOpenSubscription(userId: string): boolean {
  const open = ["active", "trialing", "past_due", "unpaid", "paused"];
  return !!db
    .select({ id: subscription.id })
    .from(subscription)
    .where(and(eq(subscription.userId, userId), inArray(subscription.status, open)))
    .get();
}

export function getCustomerId(userId: string): string | null {
  const row = db.select().from(billingCustomer).where(eq(billingCustomer.userId, userId)).get();
  return row?.stripeCustomerId ?? null;
}

export async function getOrCreateCustomer(stripe: Stripe, user: Session["user"]): Promise<string> {
  const details = { email: user.email, name: user.name };
  const existing = getCustomerId(user.id);
  if (existing) {
    await stripe.customers.update(existing, details);
    return existing;
  }
  const customer = await stripe.customers.create(
    { ...details, metadata: { userId: user.id } },
    // Two clicks at once still create only one customer.
    { idempotencyKey: `tralo-customer-${user.id}` },
  );
  db.insert(billingCustomer)
    .values({ userId: user.id, stripeCustomerId: customer.id })
    .onConflictDoNothing()
    .run();
  return customer.id;
}

/** Finds or creates the settings for Stripe's "manage billing" page. */
export async function getPortalConfiguration(stripe: Stripe): Promise<string> {
  for await (const config of stripe.billingPortal.configurations.list({ active: true, limit: 100 })) {
    if (config.metadata?.app === "tralo") return config.id;
  }
  const created = await stripe.billingPortal.configurations.create({
    metadata: { app: "tralo" },
    features: {
      invoice_history: { enabled: true },
      payment_method_update: { enabled: true },
      subscription_cancel: { enabled: true, mode: "at_period_end" },
    },
  });
  return created.id;
}
