import { expect, it } from "vitest";
import { addDays, dayOf, dueStatus, formatDue, isDueSoon, isRealDay } from "@/lib/due";
import { cardEditSchema, DESCRIPTION_MAX } from "@/lib/validation";

const now = new Date(2027, 0, 31, 15, 30); // January 31, 3:30 PM on this device's clock.
const due = (dueDate: string | null, dueTime: string | null = null) => ({ dueDate, dueTime });

it("reads the day from the device's own calendar", () => {
  expect(dayOf(now)).toBe("2027-01-31");
  expect(dayOf(new Date(2027, 0, 31, 0, 0))).toBe("2027-01-31");
  expect(dayOf(new Date(2027, 0, 31, 23, 59))).toBe("2027-01-31");
});

it("adds days across months, years and leap days", () => {
  expect(addDays("2027-01-31", 1)).toBe("2027-02-01");
  expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
  expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
});

it.each([
  ["2027-01-30", null, "overdue"],
  ["2027-01-31", null, "today"],
  ["2027-01-31", "15:29", "overdue"],
  ["2027-01-31", "15:30", "today"],
  ["2027-02-01", "00:00", "tomorrow"],
  ["2027-02-02", null, "later"],
])("%s %s is %s", (date, time, status) => expect(dueStatus(due(date, time), now, true)).toBe(status));

it("ignores times when the setting hides them", () => {
  expect(dueStatus(due("2027-01-31", "09:00"), now, false)).toBe("today");
  expect(formatDue(due("2027-01-05", "15:00"), false)).toBe("Jan 5");
  expect(formatDue(due("2027-01-05", "15:00"), true)).toBe("Jan 5, 3:00 PM");
  expect(formatDue(due("2027-01-05", "00:05"), true)).toBe("Jan 5, 12:05 AM");
  expect(formatDue(due("2028-01-05"), true, 2027)).toBe("Jan 5, 2028");
});

it("counts overdue cards and the next 7 days as soon", () => {
  expect(["2026-05-01", "2027-01-31", "2027-02-07", "2027-02-08"].map((d) => isDueSoon(due(d), now))).toEqual([true, true, true, false]);
  expect(isDueSoon(due(null), now)).toBe(false);
});

it("accepts only real dates and times, and tidies descriptions", () => {
  expect(["2028-02-29", "2027-02-29", "2027-13-01", "27-1-1", "tomorrow"].map(isRealDay)).toEqual([true, false, false, false, false]);
  const card = { title: "Card", listId: "list" };
  const ok = (extra: object) => cardEditSchema.safeParse({ ...card, ...extra }).success;
  expect(ok({ dueDate: "2027-02-30" })).toBe(false);
  expect(ok({ dueDate: "2027-02-03", dueTime: "24:00" })).toBe(false);
  expect(ok({ dueDate: "", dueTime: "10:00" })).toBe(false);
  expect(ok({ dueDate: "2027-02-03", dueTime: "" })).toBe(true);
  expect(ok({ description: "x".repeat(DESCRIPTION_MAX) })).toBe(true);
  expect(ok({ description: "x".repeat(DESCRIPTION_MAX + 1) })).toBe(false);
  expect(cardEditSchema.parse({ ...card, description: " one\r\ntwo \r\n" }).description).toBe("one\ntwo");
  expect(cardEditSchema.parse({ ...card, description: " " }).description).toBeNull();
});
