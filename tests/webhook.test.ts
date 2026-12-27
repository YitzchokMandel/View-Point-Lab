import Stripe from "stripe";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
// These tests cover paid plans, so switch payments on whatever plans.ts says.
vi.mock("@/config/plans", async (original) => ({ ...(await original<object>()), PAYMENTS_ENABLED: true }));

import { POST } from "@/app/api/stripe/webhook/route";
import { db, runMigrations } from "@/db";
import { purchase, stripeEvent, subscription, user } from "@/db/schema";
import { getAccess, getStripe } from "@/lib/billing";

const DAY = 86_400_000;
const stripe = new Stripe("sk_test_not_a_real_key");
const nowSeconds = () => Math.floor(Date.now() / 1000);

beforeAll(runMigrations);
beforeEach(() => {
  vi.restoreAllMocks();
  for (const table of [purchase, subscription, stripeEvent, user]) db.delete(table).run();
  const now = new Date();
  db.insert(user)
    .values({ id: "u1", name: "A B", firstName: "A", lastName: "B", email: "a@example.com", createdAt: now, updatedAt: now })
    .run();
});

function send(event: object, secret = "whsec_test_secret") {
  const payload = JSON.stringify({ object: "event", created: nowSeconds(), ...event });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  return POST(
    new Request("http://localhost:3000/api/stripe/webhook", {
      method: "POST",
      body: payload,
      headers: { "stripe-signature": signature },
    }),
  );
}

const paid = (n: number, plan: string, extra: object = {}) => ({
  id: `evt_${n}`,
  type: "checkout.session.completed",
  data: {
    object: {
      id: `cs_${n}`, mode: "payment", payment_status: "paid", payment_intent: `pi_${n}`,
      metadata: { userId: "u1", plan }, ...extra,
    },
  },
});

function stripeSays(status: string, extra: object = {}) {
  return vi.spyOn(getStripe()!.subscriptions, "retrieve").mockResolvedValue({
    id: "sub_1", status, metadata: { userId: "u1", plan: "pro" }, cancel_at: null, cancel_at_period_end: false,
    items: { data: [{ current_period_end: nowSeconds() + 86400 * 30 }] }, ...extra,
  } as never);
}
const subEvent = (n: number, type: string) => ({
  id: `evt_s${n}`, type: `customer.subscription.${type}`, data: { object: { id: "sub_1" } },
});

it("refuses a wrong or missing signature", async () => {
  expect((await send(paid(1, "pro"), "whsec_wrong")).status).toBe(400);
  const unsigned = new Request("http://localhost:3000/x", { method: "POST", body: JSON.stringify(paid(1, "pro")) });
  expect((await POST(unsigned)).status).toBe(400);
  expect(getAccess("u1").plan).toBe("free");
});

it("grants lifetime and timed one-time access", async () => {
  expect((await send(paid(1, "basic"))).status).toBe(200);
  const basic = getAccess("u1");
  expect(basic.plan).toBe("basic");
  expect(Math.abs(basic.endsAt!.getTime() - Date.now() - 30 * DAY)).toBeLessThan(5000);
  await send(paid(2, "pro"));
  expect(getAccess("u1")).toMatchObject({ plan: "pro", endsAt: null });
});

it("applies a repeated event once, and stacks a real second pass", async () => {
  await send(paid(1, "basic"));
  await send(paid(1, "basic"));
  await send({ ...paid(1, "basic"), id: "evt_other" }); // Same payment, different event.
  expect(db.select().from(purchase).all()).toHaveLength(1);
  await send(paid(2, "basic"));
  expect(Math.abs(getAccess("u1").endsAt!.getTime() - Date.now() - 60 * DAY)).toBeLessThan(5000);
});

it("grants nothing for unpaid sessions or unknown plans", async () => {
  await send(paid(1, "pro", { payment_status: "unpaid" }));
  await send(paid(2, "platinum"));
  expect(getAccess("u1").plan).toBe("free");
});

it("removes access after a full refund, not a partial one", async () => {
  await send(paid(1, "pro"));
  const refund = (id: string, refunded: boolean) => ({
    id, type: "charge.refunded", data: { object: { payment_intent: "pi_1", refunded } },
  });
  await send(refund("evt_r1", false));
  expect(getAccess("u1").plan).toBe("pro");
  await send(refund("evt_r2", true));
  expect(getAccess("u1").plan).toBe("free");
});

it("follows a subscription from failed payment to active to cancelled", async () => {
  stripeSays("incomplete");
  await send(subEvent(1, "created"));
  expect(getAccess("u1").plan).toBe("free");
  stripeSays("active");
  await send(subEvent(2, "updated"));
  expect(getAccess("u1")).toMatchObject({ plan: "pro", source: "subscription" });
  stripeSays("active", { cancel_at_period_end: true });
  await send(subEvent(3, "updated"));
  expect(getAccess("u1").endsAt).not.toBeNull();
  stripeSays("canceled");
  await send(subEvent(4, "deleted"));
  expect(getAccess("u1").plan).toBe("free");
});

it("lets Stripe retry when something fails midway", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(getStripe()!.subscriptions, "retrieve").mockRejectedValueOnce(new Error("offline"));
  expect((await send(subEvent(1, "created"))).status).toBe(500);
  stripeSays("active");
  expect((await send(subEvent(1, "created"))).status).toBe(200);
  expect(getAccess("u1").plan).toBe("pro");
});
