import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { db, runMigrations } from "@/db";
import { account, rateLimit, session, user, verification } from "@/db/schema";

const emails = vi.hoisted(() => [] as { to: string; subject: string; text: string }[]);
vi.mock("@/lib/email", () => ({ sendEmail: async (e: (typeof emails)[number]) => void emails.push(e) }));

import { POST as checkout } from "@/app/api/checkout/route";
import { auth } from "@/lib/auth";

const ORIGIN = "http://localhost:3000";
const person = {
  name: "ignored", firstName: "Ada", lastName: "Lovelace", username: "Ada_L",
  email: "Ada@Example.com", password: "first password", phone: "",
};

beforeAll(runMigrations);
beforeEach(() => {
  for (const table of [session, account, verification, rateLimit, user]) db.delete(table).run();
  emails.length = 0;
});

function call(path: string, body?: object, cookie = "") {
  return auth.handler(
    new Request(path.startsWith("http") ? path : `${ORIGIN}/api/auth${path}`, {
      method: body ? "POST" : "GET",
      body: body && JSON.stringify(body),
      headers: { "content-type": "application/json", origin: ORIGIN, "x-forwarded-for": "203.0.113.5", cookie },
    }),
  );
}
const cookieOf = (r: Response) => r.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const lastLink = () => emails.at(-1)!.text.match(/http\S+/)![0];
const loggedIn = async (cookie: string) => !!(await (await call("/get-session", undefined, cookie)).json());

async function signUpAndVerify() {
  expect((await call("/sign-up/email", person)).status).toBe(200);
  return cookieOf(await call(lastLink()));
}

it("signs up, saves clean details, and requires confirmation before login", async () => {
  expect((await call("/sign-up/email", person)).status).toBe(200);
  expect(db.select().from(user).get()).toMatchObject({
    name: "Ada Lovelace", email: "ada@example.com", username: "ada_l", displayUsername: "Ada_L",
    phone: null, emailVerified: false,
  });
  expect(db.select().from(account).get()!.password).not.toContain(person.password);

  const early = await call("/sign-in/username", { username: "ada_l", password: person.password });
  expect(early.status).toBe(403);
  expect(emails).toHaveLength(2);
  expect(lastLink()).toContain("callbackURL=%2Fchoose-plan");

  const verified = await call(lastLink());
  expect(verified.headers.get("location")).toBe("/choose-plan");
  expect(await loggedIn(cookieOf(verified))).toBe(true);
});

it("logs in by username or email in any capitals, with identical failures", async () => {
  await signUpAndVerify();
  expect((await call("/sign-in/username", { username: "ADA_L", password: person.password })).status).toBe(200);
  expect((await call("/sign-in/email", { email: "ADA@example.com", password: person.password })).status).toBe(200);
  const wrong = await call("/sign-in/email", { email: person.email, password: "wrong password" });
  const nobody = await call("/sign-in/email", { email: "nobody@example.com", password: "wrong password" });
  expect(wrong.status).toBe(401);
  expect([nobody.status, await nobody.text()]).toEqual([wrong.status, await wrong.text()]);
});

it("checks every field on the server", async () => {
  for (const bad of [{ username: "a b c" }, { password: "short" }, { firstName: " " }, { phone: "12" }, { email: "nope" }]) {
    db.delete(rateLimit).run();
    expect((await call("/sign-up/email", { ...person, ...bad })).status).toBe(400);
  }
  expect(db.select().from(user).all()).toHaveLength(0);
});

it("refuses a taken username, and hides that an email is taken", async () => {
  await signUpAndVerify();
  const sameName = await call("/sign-up/email", { ...person, email: "other@example.com", username: "ADA_l" });
  expect(sameName.status).toBe(400);
  const sameEmail = await call("/sign-up/email", { ...person, username: "other1" });
  const fresh = await call("/sign-up/email", { ...person, username: "other2", email: "new@example.com" });
  expect(sameEmail.status).toBe(fresh.status);
  expect(Object.keys((await sameEmail.json()).user)).toEqual(Object.keys((await fresh.json()).user));
  expect(emails.some((e) => e.to === "ada@example.com" && e.subject.includes("already have"))).toBe(true);
  expect(db.select().from(user).all()).toHaveLength(2);
});

it("resets a password once and logs out old sessions", async () => {
  const cookie = await signUpAndVerify();
  const known = await call("/request-password-reset", { email: person.email, redirectTo: "/reset-password" });
  const token = new URL(lastLink()).pathname.split("/").at(-1)!;
  const unknown = await call("/request-password-reset", { email: "nobody@example.com", redirectTo: "/reset-password" });
  expect(await unknown.text()).toBe(await known.text());

  const reset = (newPassword: string) => call("/reset-password", { token, newPassword });
  expect((await reset("second password")).status).toBe(200);
  expect((await reset("third password")).status).toBe(400);
  expect(await loggedIn(cookie)).toBe(false);
  expect((await call("/sign-in/username", { username: "ada_l", password: person.password })).status).toBe(401);
  expect((await call("/sign-in/username", { username: "ada_l", password: "second password" })).status).toBe(200);
});

it("edits the profile and username, and ignores fields people may not set", async () => {
  const cookie = await signUpAndVerify();
  const update = (body: object) => call("/update-user", body, cookie);
  expect((await update({ firstName: "Grace", lastName: "Hopper", phone: "+1 555 010 9999", name: "x", image: "y" })).status).toBe(200);
  expect((await update({ username: "Grace.H" })).status).toBe(200);
  expect(db.select().from(user).get()).toMatchObject({
    name: "Grace Hopper", phone: "+1 555 010 9999", username: "grace.h", displayUsername: "Grace.H", image: null,
  });
  expect((await update({ firstName: "Grace", lastName: "Hopper", phone: "" })).status).toBe(200);
  expect(db.select().from(user).get()!.phone).toBeNull();
});

it("changes email only after both addresses confirm", async () => {
  const cookie = await signUpAndVerify();
  await call("/change-email", { newEmail: "new@example.com", callbackURL: "/account?email=confirmed" }, cookie);
  expect(emails.at(-1)!.to).toBe("ada@example.com");
  await call(lastLink(), undefined, cookie);
  expect(db.select().from(user).get()!.email).toBe("ada@example.com");
  expect(emails.at(-1)!.to).toBe("new@example.com");
  await call(lastLink(), undefined, cookie);
  expect(db.select().from(user).get()).toMatchObject({ email: "new@example.com", emailVerified: true });
});

it("limits repeated login attempts", async () => {
  const codes = [];
  for (let i = 0; i < 6; i++) {
    codes.push((await call("/sign-in/email", { email: "nobody@example.com", password: "wrong password" })).status);
  }
  expect(codes).toEqual([401, 401, 401, 401, 401, 429]);
});

it("guards checkout against strangers, other sites and bad plans", async () => {
  const cookie = await signUpAndVerify();
  const buy = (headers: Record<string, string>, body: object) =>
    checkout(new Request(`${ORIGIN}/api/checkout`, { method: "POST", headers, body: JSON.stringify(body) }));
  const ok = { plan: "pro", billing: "monthly" };
  expect((await buy({ origin: ORIGIN }, ok)).status).toBe(401);
  expect((await buy({ origin: "https://evil.example", cookie }, ok)).status).toBe(403);
  expect((await buy({ origin: ORIGIN, cookie }, { ...ok, plan: "toString" })).status).toBe(400);
  expect((await buy({ origin: ORIGIN, cookie }, { ...ok, billing: "weekly" })).status).toBe(400);
});
