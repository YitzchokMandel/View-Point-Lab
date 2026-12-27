import { z } from "zod";
import { BILLING_LABELS, BILLING_OPTIONS, CURRENCY, includesPlan, isPaidPlan, PAYMENTS_ENABLED, PLANS } from "@/config/plans";
import { authorize, fail, PAYMENTS_OFF, STRIPE_DOWN } from "@/lib/api";
import { APP_URL } from "@/lib/app-url";
import { getAccess, getOrCreateCustomer, getStripe, hasOpenSubscription } from "@/lib/billing";

const bodySchema = z.object({
  plan: z.string().refine(isPaidPlan),
  billing: z.enum(BILLING_OPTIONS),
});

/** Starts a payment on Stripe's own page. The price always comes from plans.ts. */
export async function POST(request: Request) {
  const { user, error } = await authorize(request);
  if (error) return error;

  const body = bodySchema.safeParse(await request.json().catch(() => null));
  if (!body.success || !isPaidPlan(body.data.plan)) return fail(400, "Choose a plan and try again.");
  const { plan, billing } = body.data;

  if (!PAYMENTS_ENABLED) return fail(503, PAYMENTS_OFF);

  if (hasOpenSubscription(user.id)) {
    return fail(409, "You already have a subscription. Cancel it from your account page before choosing another plan.");
  }
  const access = getAccess(user.id);
  if (access.source === "purchase" && !access.endsAt && includesPlan(access.plan, plan)) {
    return fail(409, "You already have lifetime access to this plan.");
  }

  const stripe = getStripe();
  if (!stripe) return fail(503, PAYMENTS_OFF);

  try {
    const customer = await getOrCreateCustomer(stripe, user);

    // Close unfinished payment pages so a customer can't pay twice by accident.
    for await (const open of stripe.checkout.sessions.list({ customer, status: "open", limit: 100 })) {
      await stripe.checkout.sessions.expire(open.id);
    }

    const metadata = { userId: user.id, plan, billing };
    const recurring =
      billing === "one_time" ? undefined : { interval: billing === "annual" ? ("year" as const) : ("month" as const) };

    const session = await stripe.checkout.sessions.create({
      mode: recurring ? "subscription" : "payment",
      customer,
      metadata,
      ...(recurring ? { subscription_data: { metadata } } : {}),
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: CURRENCY,
            unit_amount: PLANS[plan].prices[billing],
            product_data: { name: `Tralo ${PLANS[plan].name} (${BILLING_LABELS[billing].toLowerCase()})` },
            recurring,
          },
        },
      ],
      success_url: `${APP_URL}/dashboard?checkout=done`,
      cancel_url: `${APP_URL}/choose-plan?checkout=cancelled`,
    });
    return Response.json({ url: session.url });
  } catch (e) {
    console.error("Checkout failed:", e);
    return fail(502, STRIPE_DOWN);
  }
}
