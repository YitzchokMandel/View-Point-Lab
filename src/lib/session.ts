import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "./auth";

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

/** For pages that need a login. Everyone else is sent to the login page. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session.user;
}

/** For login and sign-up pages, which make no sense when already logged in. */
export async function redirectIfLoggedIn() {
  if (await getSession()) redirect("/dashboard");
}
