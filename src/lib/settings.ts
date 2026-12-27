import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";

/** Whether this person's due dates can have a time. */
export function showsDueTimes(userId: string) {
  return db.select({ on: user.dueTimes }).from(user).where(eq(user.id, userId)).get()?.on ?? false;
}

/** Turning this off hides saved times without deleting them. */
export function saveDueTimes(userId: string, on: boolean) {
  db.update(user).set({ dueTimes: on }).where(eq(user.id, userId)).run();
}
