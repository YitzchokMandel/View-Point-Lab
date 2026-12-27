"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Notice } from "@/components/form";

const MAX_CHECKS = 15;

/** Shown for the few seconds between paying and Stripe confirming the payment. */
export function PaymentPending() {
  const router = useRouter();
  const [checks, setChecks] = useState(0);

  useEffect(() => {
    if (checks >= MAX_CHECKS) return;
    const timer = setTimeout(() => {
      router.refresh();
      setChecks(checks + 1);
    }, 2000);
    return () => clearTimeout(timer);
  }, [checks, router]);

  return (
    <div className="mt-6">
      <Notice>
        {checks < MAX_CHECKS
          ? "Waiting for Stripe to confirm your payment. This page updates by itself."
          : "Your payment is taking longer than usual to confirm. Your plan will change as soon as it does, so there's no need to pay again."}
      </Notice>
    </div>
  );
}
