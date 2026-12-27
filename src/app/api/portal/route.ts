import { authorize, fail, PAYMENTS_OFF, STRIPE_DOWN } from "@/lib/api";
import { APP_URL } from "@/lib/app-url";
import { getCustomerId, getPortalConfiguration, getStripe } from "@/lib/billing";

/** Opens Stripe's page for changing a card, cancelling, or viewing invoices. */
export async function POST(request: Request) {
  const { user, error } = await authorize(request);
  if (error) return error;

  const customer = getCustomerId(user.id);
  if (!customer) return fail(404, "You don't have any billing details yet.");
  const stripe = getStripe();
  if (!stripe) return fail(503, PAYMENTS_OFF);

  try {
    const session = await stripe.billingPortal.sessions.create({
      customer,
      configuration: await getPortalConfiguration(stripe),
      return_url: `${APP_URL}/account`,
    });
    return Response.json({ url: session.url });
  } catch (e) {
    console.error("Billing page failed:", e);
    return fail(502, STRIPE_DOWN);
  }
}
