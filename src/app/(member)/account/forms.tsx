"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { Field, Notice, useForm } from "@/components/form";
import { openBillingPage } from "@/components/open-billing-page";
import { authClient, errorMessage } from "@/lib/auth-client";
import { dueSettingSchema, emailField, PASSWORD_MIN, passwordField, profileSchema, usernameField } from "@/lib/validation";
import { saveDueSettingAction } from "./actions";

export function ProfileForm(user: { firstName: string; lastName: string; phone: string }) {
  const router = useRouter();
  const { errors, busy, message, formProps } = useForm(profileSchema, async (data) => {
    const { error } = await authClient.updateUser(data);
    if (error) return { error: errorMessage(error) };
    router.refresh();
    return { success: "Your details are saved." };
  });
  return (
    <form {...formProps} className="space-y-5">
      <Field label="First name" name="firstName" autoComplete="given-name" defaultValue={user.firstName} error={errors.firstName} />
      <Field label="Last name" name="lastName" autoComplete="family-name" defaultValue={user.lastName} error={errors.lastName} />
      <Field label="Phone number (optional)" name="phone" type="tel" autoComplete="tel" defaultValue={user.phone} error={errors.phone} />
      {message}
      <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save details"}</button>
    </form>
  );
}

export function DueDatesForm({ showTimes }: { showTimes: boolean }) {
  const { busy, message, formProps } = useForm(dueSettingSchema, async (data) => {
    const { error } = await saveDueSettingAction(data);
    return error ? { error } : { success: "Your setting is saved." };
  });
  const options = [
    { value: "date", name: "Date only", example: "Such as Jan 5", on: !showTimes },
    { value: "time", name: "Date and time", example: "Such as Jan 5, 3:00 PM. Adding a time is optional.", on: showTimes },
  ];
  return (
    <form {...formProps} className="space-y-5">
      <fieldset className="space-y-3">
        <legend className="mb-3 text-muted">What due dates on your cards can include</legend>
        {options.map((option) => (
          <label key={option.value} className="flex cursor-pointer items-start gap-3">
            <input type="radio" name="dueDates" value={option.value} defaultChecked={option.on} className="mt-1 size-4 accent-accent" />
            <span>
              <span className="block font-medium">{option.name}</span>
              <span className="block text-sm text-muted">{option.example}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {message}
      <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save setting"}</button>
    </form>
  );
}

export function UsernameForm({ username }: { username: string }) {
  const router = useRouter();
  const { errors, busy, message, formProps } = useForm(z.object({ username: usernameField }), async (data) => {
    const { error } = await authClient.updateUser(data);
    if (error) return { error: errorMessage(error) };
    router.refresh();
    return { success: "Your username is saved." };
  });
  return (
    <form {...formProps} className="space-y-5">
      <Field
        label="Username"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={username}
        error={errors.username}
      />
      {message}
      <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save username"}</button>
    </form>
  );
}

export function EmailForm({ email }: { email: string }) {
  const { errors, busy, message, formProps } = useForm(z.object({ email: emailField }), async (data) => {
    if (data.email === email) return { error: "That's already your email address." };
    const { error } = await authClient.changeEmail({ newEmail: data.email, callbackURL: "/account?email=confirmed" });
    if (error) return { error: errorMessage(error) };
    return { success: "Check your email for a link to finish the change." };
  });
  return (
    <form {...formProps} className="space-y-5">
      <Field label="Email address" name="email" type="email" autoComplete="email" defaultValue={email} error={errors.email} />
      {message}
      <button className="btn" disabled={busy}>{busy ? "Sending…" : "Change email"}</button>
    </form>
  );
}

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password."),
  newPassword: passwordField,
});

export function PasswordForm() {
  const { errors, busy, message, formProps } = useForm(passwordSchema, async (data, form) => {
    const { error } = await authClient.changePassword({ ...data, revokeOtherSessions: true });
    if (error?.code === "INVALID_PASSWORD") return { error: "Your current password isn't right." };
    if (error) return { error: errorMessage(error) };
    form.reset();
    return { success: "Your password is changed. Other devices have been logged out." };
  });
  return (
    <form {...formProps} className="space-y-5">
      <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" error={errors.currentPassword} />
      <Field
        label="New password"
        name="newPassword"
        type="password"
        autoComplete="new-password"
        hint={`At least ${PASSWORD_MIN} characters.`}
        error={errors.newPassword}
      />
      {message}
      <button className="btn" disabled={busy}>{busy ? "Changing…" : "Change password"}</button>
    </form>
  );
}

export function ManageBilling() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <button
        type="button"
        className="btn-quiet"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          const problem = await openBillingPage("/api/portal");
          if (problem) {
            setError(problem);
            setBusy(false);
          }
        }}
      >
        {busy ? "Opening…" : "Change card or cancel"}
      </button>
      {error && <Notice tone="error">{error}</Notice>}
    </>
  );
}
