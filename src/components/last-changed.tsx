"use client";

import { useNow } from "./use-now";

const words = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

export function ago(date: Date, now: Date) {
  const minutes = Math.round((now.getTime() - date.getTime()) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return words.format(-minutes, "minute");
  if (minutes < 60 * 24) return words.format(-Math.round(minutes / 60), "hour");
  return words.format(-Math.round(minutes / 60 / 24), "day");
}

export function LastChanged({ by, at }: { by: string | null; at: Date | null }) {
  const now = useNow();
  if (!at || !now) return null;
  return <p className="text-sm text-muted wrap-anywhere">Last changed{by && ` by ${by}`}, {ago(at, now)}</p>;
}
