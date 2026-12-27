"use client";

import { z } from "zod";
import { Field, useForm } from "@/components/form";
import { authClient, errorMessage } from "@/lib/auth-client";
import { PASSWORD_MIN, passwordField } from "@/lib/validation";

export function ResetPasswordForm({ token }: { token: string }) {
  const { errors, busy, message, formProps } = useForm(z.object({ password: passwordField }), async ({ password }) => {
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    if (error?.code === "INVALID_TOKEN") {
      return { error: "This link has expired or was already used. Ask for a new one from the log in page." };
    }
    if (error) return { error: errorMessage(error) };
    window.location.assign("/login?reset=done");
  });
  return (
    <form {...formProps} className="mt-8 space-y-5">
      <Field
        label="New password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN} characters.`}
        error={errors.password}
      />
      {message}
      <button className="btn w-full" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
    </form>
  );
}
