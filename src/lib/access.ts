import { includesPlan, isPaidPlan, PLAN_ORDER, type Plan } from "@/config/plans";

export type SubscriptionRecord = {
  plan: string;
  status: string;
  currentPeriodEnd: Date | null;
  cancelAt: Date | null;
};
export type PurchaseRecord = { plan: string; expiresAt: Date | null; refunded: boolean };

export type Access = {
  plan: Plan;
  source: "none" | "subscription" | "purchase";
  /** When access stops. Null if it renews or lasts forever. */
  endsAt: Date | null;
  renewsAt: Date | null;
  paymentProblem: boolean;
};

const FREE: Access = {
  plan: "free",
  source: "none",
  endsAt: null,
  renewsAt: null,
  paymentProblem: false,
};

/** What everyone gets while payments are switched off. */
export const EVERYTHING: Access = { ...FREE, plan: PLAN_ORDER[PLAN_ORDER.length - 1] };

// "past_due" keeps access while Stripe retries a failed renewal. Stripe then
// marks the subscription cancelled or unpaid, which ends access.
const PAYING = ["active", "trialing", "past_due"];

/** The one place that decides what a customer can use. */
export function resolveAccess(
  subscriptions: SubscriptionRecord[],
  purchases: PurchaseRecord[],
  now = new Date(),
): Access {
  const options: Access[] = [];

  for (const s of subscriptions) {
    if (!isPaidPlan(s.plan) || !PAYING.includes(s.status)) continue;
    if (s.cancelAt && s.cancelAt <= now) continue;
    options.push({
      plan: s.plan,
      source: "subscription",
      endsAt: s.cancelAt,
      renewsAt: s.cancelAt ? null : s.currentPeriodEnd,
      paymentProblem: s.status === "past_due",
    });
  }
  for (const p of purchases) {
    if (!isPaidPlan(p.plan) || p.refunded) continue;
    if (p.expiresAt && p.expiresAt <= now) continue;
    options.push({
      plan: p.plan,
      source: "purchase",
      endsAt: p.expiresAt,
      renewsAt: null,
      paymentProblem: false,
    });
  }

  // Highest plan wins; between equal plans, the one that lasts longest.
  return options.reduce((best, option) => {
    if (option.plan !== best.plan) return includesPlan(option.plan, best.plan) ? option : best;
    return (option.endsAt?.getTime() ?? Infinity) > (best.endsAt?.getTime() ?? Infinity) ? option : best;
  }, FREE);
}
