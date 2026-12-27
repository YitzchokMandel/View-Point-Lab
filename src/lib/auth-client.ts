import { inferAdditionalFields, usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { auth } from "./auth";

export const authClient = createAuthClient({
  plugins: [usernameClient(), inferAdditionalFields<typeof auth>()],
});

type AuthError = { status: number; code?: string; message?: string };

/** Turns a server error into a sentence for the person using the site. */
export function errorMessage(error: AuthError): string {
  if (error.status === 429) return "Too many tries. Wait a minute, then try again.";
  if (error.status === 0 || error.status >= 500) return "Something went wrong on our side. Try again.";
  return error.message || "Something went wrong. Try again.";
}
