"use client";

import { startTransition, useState, useTransition } from "react";
import { Notice } from "@/components/form";

type Steps = { /** Shows the change before it's saved. */ show?: () => void; then?: () => void };

/** Runs small changes that save at once, and shows a message if one fails. */
export function useRun() {
  const [busy, start] = useTransition();
  const [error, setError] = useState("");

  function run(save: () => Promise<{ error?: string }>, { show, then }: Steps = {}) {
    setError("");
    start(async () => {
      show?.();
      let problem: string | undefined;
      try {
        problem = (await save()).error;
      } catch {
        problem = "We couldn't connect. Check your internet and try again.";
      }
      if (problem) startTransition(() => setError(problem));
      else then?.();
    });
  }

  return { run, busy, message: error ? <Notice tone="error">{error}</Notice> : null };
}
