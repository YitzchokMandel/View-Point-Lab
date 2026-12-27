"use client";

import { useState } from "react";
import { Notice } from "@/components/form";
import { openBillingPage } from "@/components/open-billing-page";
import {
  type Billing,
  BILLING_LABELS,
  BILLING_OPTIONS,
  formatPrice,
  oneTimeSummary,
  type PaidPlan,
  PLANS,
} from "@/config/plans";

const PER: Record<Billing, string> = { monthly: "a month", annual: "a year", one_time: "once" };
const TERMS: Record<Exclude<Billing, "one_time">, string> = {
  monthly: "Renews every month until you cancel",
  annual: "Renews every year until you cancel",
};

export function PlanPicker({ disabled }: { disabled: boolean }) {
  const [billing, setBilling] = useState<Billing>("monthly");
  const [busy, setBusy] = useState<PaidPlan | null>(null);
  const [error, setError] = useState("");

  async function choose(plan: PaidPlan) {
    setBusy(plan);
    setError("");
    const problem = await openBillingPage("/api/checkout", { plan, billing });
    if (problem) {
      setError(problem);
      setBusy(null);
    }
  }

  return (
    <div className="mt-8">
      <fieldset>
        <legend className="font-medium">How do you want to pay?</legend>
        <div className="mt-2 flex flex-wrap gap-x-6">
          {BILLING_OPTIONS.map((option) => (
            <label key={option} className="flex min-h-11 cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="billing"
                value={option}
                checked={billing === option}
                onChange={() => setBilling(option)}
                className="size-5 accent-accent"
              />
              {BILLING_LABELS[option]}
            </label>
          ))}
        </div>
      </fieldset>

      {error && <div className="mt-5"><Notice tone="error">{error}</Notice></div>}

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        {(Object.keys(PLANS) as PaidPlan[]).map((id) => {
          const plan = PLANS[id];
          return (
            <section key={id} aria-labelledby={`plan-${id}`} className="flex flex-col rounded-xl border border-line p-6">
              <h2 id={`plan-${id}`} className="text-xl">{plan.name}</h2>
              <p className="mt-1 text-muted">{plan.description}</p>
              <p className="mt-5">
                <span className="text-3xl font-semibold tabular-nums">{formatPrice(plan.prices[billing])}</span>{" "}
                <span className="text-muted">{PER[billing]}</span>
              </p>
              <p className="mt-1 text-sm text-muted">
                {billing === "one_time" ? oneTimeSummary(id) : TERMS[billing]}
              </p>
              <ul className="mt-5 mb-6 list-disc space-y-1.5 pl-5 marker:text-accent">
                {plan.features.map((feature) => <li key={feature}>{feature}</li>)}
              </ul>
              <button type="button" className="btn mt-auto w-full" disabled={disabled || busy !== null} onClick={() => choose(id)}>
                {busy === id ? "Opening secure payment…" : `Continue with ${plan.name}`}
              </button>
            </section>
          );
        })}
      </div>
      <p className="mt-6 text-sm text-muted">
        You&apos;ll enter your card on Stripe&apos;s secure page. Tralo never sees or stores your card number.
      </p>
    </div>
  );
}
