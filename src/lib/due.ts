// Due dates are plain text such as "2027-01-05" and "15:00", meaning the calendar
// and clock on the wall. Nothing is converted between time zones.

export type Due = { dueDate: string | null; dueTime: string | null };
export type DueStatus = "overdue" | "today" | "tomorrow" | "later";

const two = (n: number) => String(n).padStart(2, "0");

/** The day on this device's calendar. */
export const dayOf = (now: Date) => `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

export function addDays(day: string, days: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** False for dates that don't exist, such as February 30. */
export function isRealDay(day: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === day;
}

/** Times count only if the person's setting shows them. */
export function dueStatus({ dueDate, dueTime }: Due, now: Date, showTimes: boolean): DueStatus | null {
  if (!dueDate) return null;
  const today = dayOf(now);
  if (dueDate < today) return "overdue";
  if (dueDate === today) {
    const clock = `${two(now.getHours())}:${two(now.getMinutes())}`;
    return showTimes && dueTime && dueTime < clock ? "overdue" : "today";
  }
  return dueDate === addDays(today, 1) ? "tomorrow" : "later";
}

/** Overdue, or due within the next 7 days. */
export const isDueSoon = (due: Due, now: Date) => !!due.dueDate && due.dueDate <= addDays(dayOf(now), 7);

/** Such as "Jan 5", "Jan 5, 2028" or "Jan 5, 3:00 PM". The year shows when it isn't this one. */
export function formatDue({ dueDate, dueTime }: Due, showTimes: boolean, thisYear?: number) {
  if (!dueDate) return "";
  const year = Number(dueDate.slice(0, 4));
  const date = new Date(`${dueDate}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: thisYear && year !== thisYear ? "numeric" : undefined,
    timeZone: "UTC",
  });
  return showTimes && dueTime ? `${date}, ${formatTime(dueTime)}` : date;
}

export function formatTime(time: string) {
  const [hour, minute] = time.split(":");
  return `${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? "AM" : "PM"}`;
}
