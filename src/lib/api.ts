import "server-only";
import { APP_URL } from "./app-url";
import { auth } from "./auth";

export const fail = (status: number, message: string) => Response.json({ message }, { status });

/** The logged-in user, or an error response. Refuses requests sent from other sites. */
export async function authorize(request: Request) {
  if (request.headers.get("origin") !== new URL(APP_URL).origin) {
    return { error: fail(403, "This request came from another site.") };
  }
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return { error: fail(401, "Log in and try again.") };
  return { user: session.user };
}

export const PAYMENTS_OFF = "Payments aren't set up yet. You can keep using the free plan.";
export const STRIPE_DOWN = "We couldn't reach the payment service. Try again in a moment.";
