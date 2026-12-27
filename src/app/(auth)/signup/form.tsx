"use client";

import { Field, useForm } from "@/components/form";
import { PAYMENTS_ENABLED } from "@/config/plans";
import { authClient, errorMessage } from "@/lib/auth-client";
import { PASSWORD_MIN, signUpSchema } from "@/lib/validation";

export function SignUpForm() {
  const { errors, busy, message, formProps } = useForm(signUpSchema, async (data) => {
    const { error } = await authClient.signUp.email({
      ...data,
      phone: data.phone ?? undefined,
      name: `${data.firstName} ${data.lastName}`,
    });
    if (error) return { error: errorMessage(error) };
    window.location.assign(PAYMENTS_ENABLED ? "/choose-plan" : "/dashboard");
  });

  return (
    <form {...formProps} className="mt-8 space-y-5">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="First name" name="firstName" autoComplete="given-name" error={errors.firstName} />
        <Field label="Last name" name="lastName" autoComplete="family-name" error={errors.lastName} />
      </div>
      <Field
        label="Username"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        hint="Letters, numbers, dots and underscores."
        error={errors.username}
      />
      <Field label="Email address" name="email" type="email" autoComplete="email" error={errors.email} />
      <Field label="Phone number (optional)" name="phone" type="tel" autoComplete="tel" error={errors.phone} />
      <Field
        label="Password"
        name="password"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN} characters.`}
        error={errors.password}
      />
      {message}
      <button className="btn w-full" disabled={busy}>{busy ? "Creating account…" : "Create account"}</button>
      <p className="text-sm text-muted">{PAYMENTS_ENABLED ? "You don't need a card. You can choose a plan or skip it next." : "Tralo is free to use."}</p>
    </form>
  );
}
