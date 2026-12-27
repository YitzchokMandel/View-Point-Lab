import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Notice } from "@/components/form";
import { planName } from "@/config/plans";
import { getAccess, getStripe, hasOpenSubscription } from "@/lib/billing";
import { requireUser } from "@/lib/session";
import { PlanPicker } from "./plan-picker";

export const metadata: Metadata = { title: "Choose a plan" };

export default async function ChoosePlanPage({ searchParams }: PageProps<"/choose-plan">) {
  const { error, checkout } = await searchParams;
  // Expired confirmation links land here.
  if (error) redirect("/verify-email?error=link");
  const user = await requireUser();
  const access = getAccess(user.id);
  const subscribed = hasOpenSubscription(user.id);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl">Choose a plan</h1>
          <p className="mt-2 text-muted">You&apos;re on {planName(access.plan)} now. You can change this later.</p>
        </div>
        <Link href="/dashboard" className="btn-quiet">
          {access.plan === "free" ? "Skip for now" : "Back to dashboard"}
        </Link>
      </div>
      <div className="mt-6 space-y-4 empty:hidden">
        {checkout === "cancelled" && <Notice>You left the payment page. You haven&apos;t been charged.</Notice>}
        {!getStripe() && <Notice>Payments aren&apos;t set up yet. You can keep using the free plan.</Notice>}
        {subscribed && (
          <Notice>
            You already have a subscription. To switch plans, cancel it from{" "}
            <Link href="/account" className="link">your account</Link> first.
          </Notice>
        )}
      </div>
      <PlanPicker disabled={subscribed || !getStripe()} />
    </>
  );
}
