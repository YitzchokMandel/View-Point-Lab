import type { Metadata } from "next";
import Link from "next/link";
import { includesPlan, PAYMENTS_ENABLED, type Plan, planName } from "@/config/plans";
import { getAccess } from "@/lib/billing";
import { requireUser } from "@/lib/session";
import { PaymentPending } from "./payment-pending";

export const metadata: Metadata = { title: "Dashboard" };

// Placeholders: replace these with Tralo's real features.
const FEATURES: { name: string; plan: Plan }[] = [
  { name: "First sample feature", plan: "free" },
  { name: "Second sample feature", plan: "basic" },
  { name: "Third sample feature", plan: "pro" },
];

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const { checkout } = await searchParams;
  const access = getAccess(user.id);

  return (
    <>
      <h1 className="text-3xl">Hello, {user.firstName}</h1>
      <p className="mt-2 text-muted">
        {PAYMENTS_ENABLED ? (
          <>
            You&apos;re on the {planName(access.plan)} plan.{" "}
            {access.plan !== "pro" && <Link href="/choose-plan" className="link">See paid plans</Link>}
          </>
        ) : (
          "Everything here is free to use."
        )}
      </p>
      {checkout === "done" && access.plan === "free" && <PaymentPending />}
      <ul className="mt-8 divide-y divide-line border-y border-line">
        {FEATURES.map((feature) => (
          <li key={feature.name} className="flex flex-wrap items-center justify-between gap-3 py-5">
            <h2 className="text-lg">{feature.name}</h2>
            {includesPlan(access.plan, feature.plan) ? (
              <span className="font-medium text-accent">Available</span>
            ) : (
              <Link href="/choose-plan" className="btn-quiet">Unlock with {planName(feature.plan)}</Link>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
