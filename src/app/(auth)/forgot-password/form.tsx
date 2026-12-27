"use client";

import { z } from "zod";
import { Field, useForm } from "@/components/form";
import { authClient, errorMessage } from "@/lib/auth-client";
import { emailField } from "@/lib/validation";

export function ForgotPasswordForm() {
  const { errors, busy, message, formProps } = useForm(z.object({ email: emailField }), async ({ email }) => {
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    if (error) return { error: errorMessage(error) };
    return { success: "If that address has an account, a reset link is on its way. It expires in 1 hour." };
  });
  return (
    <form {...formProps} className="mt-8 space-y-5">
      <Field label="Email address" name="email" type="email" autoComplete="email" error={errors.email} />
      {message}
      <button className="btn w-full" disabled={busy}>{busy ? "Sending…" : "Send reset link"}</button>
    </form>
  );
}
