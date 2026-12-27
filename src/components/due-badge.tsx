"use client";

import { CalendarClock } from "lucide-react";
import { type Due, dueStatus, formatDue, formatTime } from "@/lib/due";
import { useNow } from "./use-now";

type Props = { due: Due; showTimes: boolean; /** Finished cards are never late. */ done?: boolean };

export function DueBadge({ due, showTimes, done }: Props) {
  const now = useNow();
  const status = now && !done ? dueStatus(due, now, showTimes) : "later";
  const time = showTimes && due.dueTime ? `, ${formatTime(due.dueTime)}` : "";
  const date = formatDue(due, showTimes, now?.getFullYear());
  const text = { overdue: `Overdue: ${date}`, today: `Today${time}`, tomorrow: `Tomorrow${time}`, later: date }[status ?? "later"];
  const shade =
    status === "overdue" ? "bg-coral-soft text-coral-dark"
    : status === "later" ? "bg-wash text-muted"
    : "bg-amber-soft text-amber-dark";
  return (
    <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-medium ${shade}`}>
      <CalendarClock aria-hidden className="size-4 shrink-0" />
      <span><span className="sr-only">Due </span>{text}</span>
    </span>
  );
}
