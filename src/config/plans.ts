/**
 * PLANS AND PRICES: this is the one file to edit when you change them.
 *
 * - Prices are in cents, so 900 means $9.00.
 * - oneTimeDays is what a one-time payment buys: a number of days,
 *   or null for lifetime access.
 *
 * The names, prices and features below are PLACEHOLDERS. Change them before launch.
 */

/**
 * Off: everything is free for everyone. The site shows no plans or prices, and
 * refuses payments. Set to true to bring back paid plans (see README.md).
 */
export const PAYMENTS_ENABLED: boolean = false;

export const CURRENCY = "usd";

export const PLANS = {
  basic: {
    name: "Basic",
    description: "The essentials, for one person.",
    prices: { monthly: 900, annual: 9000, one_time: 1500 },
    oneTimeDays: 30 as number | null,
    features: ["Everything in Free", "Second sample feature"],
  },
  pro: {
    name: "Pro",
    description: "Everything Tralo can do.",
    prices: { monthly: 1900, annual: 19000, one_time: 39900 },
    oneTimeDays: null as number | null,
    features: ["Everything in Basic", "Third sample feature"],
  },
};

export type PaidPlan = keyof typeof PLANS;
export type Plan = "free" | PaidPlan;

/** Lowest to highest. A higher plan includes everything below it. */
export const PLAN_ORDER: readonly Plan[] = ["free", "basic", "pro"];

export const BILLING_OPTIONS = ["monthly", "annual", "one_time"] as const;
export type Billing = (typeof BILLING_OPTIONS)[number];

export const BILLING_LABELS: Record<Billing, string> = {
  monthly: "Monthly",
  annual: "Annual",
  one_time: "One-time",
};

export function isPaidPlan(value: unknown): value is PaidPlan {
  return typeof value === "string" && Object.hasOwn(PLANS, value);
}

export function planName(plan: Plan): string {
  return plan === "free" ? "Free" : PLANS[plan].name;
}

export function includesPlan(current: Plan, needed: Plan): boolean {
  return PLAN_ORDER.indexOf(current) >= PLAN_ORDER.indexOf(needed);
}

export function formatPrice(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: CURRENCY,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

export function oneTimeSummary(plan: PaidPlan): string {
  const days = PLANS[plan].oneTimeDays;
  return days === null ? "Lifetime access" : `${days} days of access, no renewal`;
}
