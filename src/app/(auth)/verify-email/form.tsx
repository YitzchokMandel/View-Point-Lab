"use client";

import { z } from "zod";
import { Field, useForm } from "@/components/form";
import { authClient, errorMessage } from "@/lib/auth-client";
import { emailField } from "@/lib/validation";

export function ResendForm() {
  const { errors, busy, message, formProps } = useForm(z.object({ email: emailField }), async ({ email }) => {
    const { error } = await authClient.sendVerificationEmail({ email, callbackURL: "/choose-plan" });
    if (error) return { error: errorMessage(error) };
    return { success: "If that address is waiting to be confirmed, a new link is on its way." };
  });
  return (
    <form {...formProps} className="mt-5 space-y-5">
      <Field label="Email address" name="email" type="email" autoComplete="email" error={errors.email} />
      {message}
      <button className="btn-quiet" disabled={busy}>{busy ? "Sending…" : "Send a new link"}</button>
    </form>
  );
}
