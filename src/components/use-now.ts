"use client";

import { useSyncExternalStore } from "react";

const MINUTE = 60_000;
function everyMinute(tick: () => void) {
  const timer = setInterval(tick, MINUTE / 4);
  return () => clearInterval(timer);
}

/** The time on this device, to the minute. Null on the server, which may be in another time zone. */
export function useNow() {
  const minute = useSyncExternalStore<number | null>(everyMinute, () => Math.floor(Date.now() / MINUTE), () => null);
  return minute === null ? null : new Date(minute * MINUTE);
}
