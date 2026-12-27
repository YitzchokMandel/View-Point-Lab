import { z } from "zod";

export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 128;

const personName = (label: string) =>
  z.string().trim().min(1, `Enter your ${label}.`).max(60, `Your ${label} is too long.`);

export const emailField = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "That email address is too long.")
  .pipe(z.email("Enter a valid email address, like name@example.com."));

export const usernameField = z
  .string()
  .trim()
  .min(3, "Use at least 3 characters.")
  .max(30, "Use 30 characters or fewer.")
  .regex(/^[a-zA-Z0-9_.]+$/, "Use only letters, numbers, dots and underscores.");

export const passwordField = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use ${PASSWORD_MAX} characters or fewer.`);

/** Optional. Blank becomes null. */
export const phoneField = z
  .string()
  .trim()
  .nullish()
  .transform((v) => v || null)
  .refine(
    (v) => v === null || (/^\+?[\d\s().-]+$/.test(v) && /^\d{7,15}$/.test(v.replace(/\D/g, ""))),
    "Enter a valid phone number, or leave this blank.",
  );

export const profileSchema = z.object({
  firstName: personName("first name"),
  lastName: personName("last name"),
  phone: phoneField,
});

export const signUpSchema = profileSchema.extend({
  username: usernameField,
  email: emailField,
  password: passwordField,
});

export const boardSchema = z.object({
  name: z.string().trim().min(1, "Enter a board name.").max(80, "Use 80 characters or fewer."),
});

export const listSchema = z.object({
  name: z.string().trim().min(1, "Enter a list name.").max(80, "Use 80 characters or fewer."),
});

export const cardSchema = z.object({
  title: z.string().trim().min(1, "Enter a card title.").max(200, "Use 200 characters or fewer."),
});

/** Editing a card can also move it to another list. */
export const cardEditSchema = cardSchema.extend({ listId: z.string() });

/** Where a dragged card was dropped. A null beforeId means the end of the list. */
export const cardMoveSchema = z.object({ listId: z.string(), beforeId: z.string().nullable() });

export type FieldErrors = Record<string, string | undefined>;

/** The first problem for each field, ready to show next to it. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? "form")] ??= issue.message;
  return out;
}
