"use client";

import Link from "next/link";
import { z } from "zod";
import { Field, useForm } from "@/components/form";
import { authClient, errorMessage } from "@/lib/auth-client";

const schema = z.object({
  identifier: z.string().trim().min(1, "Enter your username or email address."),
  password: z.string().min(1, "Enter your password."),
});

export function LoginForm() {
  const { errors, busy, message, formProps } = useForm(schema, async ({ identifier, password }) => {
    // Usernames can't contain "@", so it always means an email address.
    const { error } = identifier.includes("@")
      ? await authClient.signIn.email({ email: identifier, password })
      : await authClient.signIn.username({ username: identifier, password });
    if (!error) {
      window.location.assign("/dashboard");
      return;
    }
    if (error.code === "EMAIL_NOT_VERIFIED") {
      return { error: "Confirm your email address first. We just sent you a new link." };
    }
    if (error.status === 429 || error.status >= 500) return { error: errorMessage(error) };
    // The same message every time, so nobody can test which accounts exist.
    return { error: "That username, email or password isn't right." };
  });

  return (
    <form {...formProps} className="mt-8 space-y-5">
      <Field
        label="Username or email"
        name="identifier"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        error={errors.identifier}
      />
      <Field label="Password" name="password" type="password" autoComplete="current-password" error={errors.password} />
      {message}
      <button className="btn w-full" disabled={busy}>{busy ? "Logging in…" : "Log in"}</button>
      <p><Link href="/forgot-password" className="link">Forgot your password?</Link></p>
    </form>
  );
}
