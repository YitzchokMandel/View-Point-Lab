import "server-only";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { username } from "better-auth/plugins";
import type { z } from "zod";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { APP_URL } from "./app-url";
import { sendEmail } from "./email";
import {
  fieldErrors,
  PASSWORD_MAX,
  PASSWORD_MIN,
  profileSchema,
  signUpSchema,
  usernameField,
} from "./validation";

/** Checks form data on the server, whatever the browser already checked. */
function check<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  const message = Object.values(fieldErrors(result.error))[0] ?? "Check the form and try again.";
  throw new APIError("BAD_REQUEST", { code: "INVALID_INPUT", message });
}

export const auth = betterAuth({
  appName: "Tralo",
  baseURL: APP_URL,
  database: drizzleAdapter(db, { provider: "sqlite", schema }),

  user: {
    additionalFields: {
      firstName: { type: "string", required: true },
      lastName: { type: "string", required: true },
      phone: { type: "string", required: false },
    },
    changeEmail: {
      enabled: true,
      // The current address must approve first, then the new one is confirmed.
      sendChangeEmailConfirmation: async ({ user, newEmail, url }) => {
        await sendEmail({
          to: user.email,
          subject: "Approve your new Tralo email address",
          text: `Someone asked to change your Tralo email to ${newEmail}.\n\nIf this was you, approve it here:\n${url}\n\nIf not, ignore this email and change your password.`,
        });
      },
    },
  },

  emailAndPassword: {
    enabled: true,
    // People can log in right after signing up, without confirming their email.
    requireEmailVerification: false,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Reset your Tralo password",
        text: `Choose a new password here. The link works once and expires in 1 hour:\n${url}\n\nIf you didn't ask for this, you can ignore it.`,
      });
    },
  },

  // Only used when someone changes their email address, never at sign-up.
  emailVerification: {
    sendOnSignUp: false,
    sendOnSignIn: false,
    expiresIn: 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({
        to: user.email,
        subject: "Confirm your new Tralo email address",
        text: `Confirm your new email address here. The link expires in 1 hour:\n${url}`,
      });
    },
  },

  plugins: [username({ minUsernameLength: 3, maxUsernameLength: 30 })],
  disabledPaths: ["/is-username-available", "/send-verification-email"],

  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email") {
        const clean = check(signUpSchema, ctx.body);
        Object.assign(ctx.body, clean, {
          name: `${clean.firstName} ${clean.lastName}`,
          displayUsername: clean.username,
          image: undefined,
        });
      }
      if (ctx.path === "/update-user") {
        const body = ctx.body as Record<string, unknown>;
        const clean: Record<string, unknown> = {};
        if ("firstName" in body || "lastName" in body || "phone" in body) {
          const profile = check(profileSchema, body);
          Object.assign(clean, profile, { name: `${profile.firstName} ${profile.lastName}` });
        }
        if ("username" in body) {
          clean.username = check(usernameField, body.username);
          clean.displayUsername = clean.username;
        }
        for (const key of Object.keys(body)) delete body[key];
        Object.assign(body, clean);
      }
    }),
  },

  rateLimit: {
    enabled: true,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      // No limit on login tries. Removing these lines would bring back the library's own limit.
      // Before launch, use { window: 60, max: 5 }, so nobody can keep guessing passwords.
      "/sign-in/email": false,
      "/sign-in/username": false,
      "/sign-up/email": { window: 60, max: 5 },
      "/request-password-reset": { window: 60, max: 3 },
      "/reset-password": { window: 60, max: 5 },
      "/change-email": { window: 60, max: 3 },
      "/change-password": { window: 60, max: 5 },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
