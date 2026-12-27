import { describe, expect, it } from "vitest";
import { type PurchaseRecord, resolveAccess, type SubscriptionRecord } from "@/lib/access";
import { fieldErrors, signUpSchema } from "@/lib/validation";

const good = {
  firstName: "Ada",
  lastName: "Lovelace",
  username: "Ada_L",
  email: " Ada@Example.com ",
  password: "long enough password",
  phone: "",
};

describe("sign-up fields", () => {
  it("accepts a blank phone and tidies the email", () => {
    expect(signUpSchema.parse(good)).toMatchObject({ phone: null, email: "ada@example.com" });
  });
  it.each([
    ["firstName", " "],
    ["lastName", ""],
    ["username", "ab"],
    ["username", "has space"],
    ["username", "me@example.com"],
    ["email", "not-an-email"],
    ["password", "short"],
    ["phone", "123"],
    ["phone", "call me maybe"],
  ])("rejects a bad %s (%j)", (field, value) => {
    const result = signUpSchema.safeParse({ ...good, [field]: value });
    expect(Object.keys(fieldErrors(result.error!))).toEqual([field]);
  });
  it.each(["+1 (555) 010-9999", "555.010.9999"])("accepts phone %s", (phone) => {
    expect(signUpSchema.safeParse({ ...good, phone }).success).toBe(true);
  });
});

describe("resolveAccess", () => {
  const now = new Date("2030-01-15");
  const past = new Date("2030-01-01");
  const future = new Date("2030-02-01");
  const sub = (o: Partial<SubscriptionRecord> = {}): SubscriptionRecord => ({
    plan: "basic", status: "active", currentPeriodEnd: future, cancelAt: null, ...o,
  });
  const buy = (o: Partial<PurchaseRecord> = {}): PurchaseRecord => ({
    plan: "basic", expiresAt: future, refunded: false, ...o,
  });
  const plan = (s: SubscriptionRecord[], p: PurchaseRecord[]) => resolveAccess(s, p, now).plan;

  it("is free with nothing bought", () => expect(plan([], [])).toBe("free"));
  it("gives an active subscriber their plan", () => {
    expect(resolveAccess([sub()], [], now)).toMatchObject({ plan: "basic", renewsAt: future, endsAt: null });
  });
  it("keeps a cancelled subscription until its paid time ends", () => {
    expect(resolveAccess([sub({ cancelAt: future })], [], now)).toMatchObject({ plan: "basic", endsAt: future, renewsAt: null });
    expect(plan([sub({ cancelAt: past })], [])).toBe("free");
  });
  it("keeps access but flags it while a renewal is retried", () => {
    expect(resolveAccess([sub({ status: "past_due" })], [], now)).toMatchObject({ plan: "basic", paymentProblem: true });
  });
  it.each(["canceled", "unpaid", "incomplete", "incomplete_expired", "paused"])("gives nothing for %s", (status) => {
    expect(plan([sub({ status })], [])).toBe("free");
  });
  it("honours passes, expiry, lifetime and refunds", () => {
    expect(plan([], [buy()])).toBe("basic");
    expect(plan([], [buy({ expiresAt: past })])).toBe("free");
    expect(plan([], [buy({ plan: "pro", expiresAt: null })])).toBe("pro");
    expect(plan([], [buy({ expiresAt: null, refunded: true })])).toBe("free");
  });
  it("uses the highest plan, then the longest", () => {
    expect(plan([sub()], [buy({ plan: "pro" })])).toBe("pro");
    expect(resolveAccess([], [buy(), buy({ expiresAt: null })], now).endsAt).toBeNull();
  });
  it("ignores unknown plans", () => expect(plan([sub({ plan: "toString" })], [])).toBe("free"));
});
