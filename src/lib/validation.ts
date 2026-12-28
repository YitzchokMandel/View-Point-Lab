import { z } from "zod";
import { COVERS } from "@/config/covers";
import { COLORS, ICONS, STICKERS } from "@/config/looks";
import { ROLES, type Role, type Switches } from "@/config/roles";
import { isRealDay } from "./due";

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

/** An optional choice from a fixed set. Blank clears it; leaving it out changes nothing. */
const choice = (allowed: string[]) =>
  z
    .string()
    .nullish()
    .refine((v) => !v || allowed.includes(v), "Choose one of the options shown.")
    .transform((v) => (v === undefined ? undefined : v || null));

export const DESCRIPTION_MAX = 5000;

/** Blank clears it; leaving it out changes nothing. Line breaks are saved the same way from every browser. */
const optionalText = z
  .string()
  .nullish()
  .transform((v) => (v === undefined ? undefined : v?.replace(/\r\n?/g, "\n").trim() || null));

export const boardSchema = z.object({
  cover: choice(COVERS.map((c) => c.id)),
  icon: choice(ICONS.map((i) => i.id)),
  name: z.string().trim().min(1, "Enter a board name.").max(80, "Use 80 characters or fewer."),
});

export const listSchema = z.object({
  icon: choice(ICONS.map((i) => i.id)),
  name: z.string().trim().min(1, "Enter a list name.").max(80, "Use 80 characters or fewer."),
});

export const cardSchema = z.object({
  title: z.string().trim().min(1, "Enter a card title.").max(200, "Use 200 characters or fewer."),
});

/** Editing a card can also move it to another list. */
export const cardEditSchema = cardSchema
  .extend({
    /** What the person was looking at. Leaving it out saves over newer changes. */
    version: z.coerce.number().int().optional(),
    listId: z.string(),
    sticker: choice(STICKERS.map((s) => s.id)),
    description: optionalText.refine(
      (v) => !v || v.length <= DESCRIPTION_MAX,
      `Use ${DESCRIPTION_MAX.toLocaleString("en-US")} characters or fewer.`,
    ),
    dueDate: optionalText.refine((v) => !v || isRealDay(v), "Enter a real date."),
    dueTime: optionalText.refine((v) => !v || /^([01]\d|2[0-3]):[0-5]\d$/.test(v), "Enter a real time."),
  })
  .refine((card) => !card.dueTime || card.dueDate !== null, { path: ["dueDate"], message: "Choose a date to go with the time." });

export const labelSchema = z.object({
  name: z.string().trim().min(1, "Enter a label name.").max(30, "Use 30 characters or fewer."),
  color: z.string().refine((v) => COLORS.some((c) => c.id === v), "Choose one of the colors shown."),
});

export const cardLabelSchema = z.object({ labelId: z.string(), on: z.boolean() });

export const cardMemberSchema = z.object({ memberId: z.string(), on: z.boolean() });

export const COMMENT_MAX = 2000;
export const commentSchema = z.object({
  text: z
    .string()
    .transform((v) => v.replace(/\r\n?/g, "\n").trim())
    .pipe(z.string().min(1, "Write a comment first.").max(COMMENT_MAX, `Use ${COMMENT_MAX.toLocaleString("en-US")} characters or fewer.`)),
});

const itemText = z.string().trim().min(1, "Enter the item.").max(200, "Use 200 characters or fewer.");
export const itemSchema = z.object({ text: itemText });
export const itemEditSchema = z.union([itemSchema, z.object({ done: z.boolean() })]);
export const itemMoveSchema = z.object({ by: z.union([z.literal(-1), z.literal(1)]) });

/** Someone else's username, with or without the @. */
const otherUsername = z
  .string()
  .trim()
  .transform((v) => v.replace(/^@/, "").toLowerCase())
  .pipe(z.string().min(1, "Enter a username.").max(30, "That username is too long."));

const role = z.enum(ROLES.map((r) => r.id));
export const switchesSchema = z.object({
  deleteCards: z.boolean(),
  manageLists: z.boolean(),
  manageLabels: z.boolean(),
  changeLook: z.boolean(),
});
/** Someone's role on one board. The switches come along when it gets its first editor. */
export const seatSchema = z.object({ boardId: z.string(), role, switches: switchesSchema.optional() });
export type Seat = { boardId: string; role: Role; switches?: Switches };
export const seatsSchema = z.object({ boards: z.array(seatSchema).min(1, "Choose at least one board.").max(1000) });

export const findPersonSchema = z.object({ username: otherUsername });
export const addPersonSchema = seatsSchema.extend({ username: otherUsername });
export const askSchema = findPersonSchema.extend({
  role: role.default("viewer"),
  message: optionalText.refine((v) => !v || v.length <= 200, "Use 200 characters or fewer."),
});

export const dueSettingSchema = z.object({ dueDates: z.enum(["date", "time"]) });

/** Where a dragged card was dropped. A null beforeId means the end of the list. */
export const cardMoveSchema = z.object({ listId: z.string(), beforeId: z.string().nullable() });

export type FieldErrors = Record<string, string | undefined>;

/** The first problem for each field, ready to show next to it. */
export function fieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) out[String(issue.path[0] ?? "form")] ??= issue.message;
  return out;
}
