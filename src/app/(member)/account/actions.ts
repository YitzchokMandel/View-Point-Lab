"use server";

import { getSession } from "@/lib/session";
import { saveDueTimes } from "@/lib/settings";
import { dueSettingSchema } from "@/lib/validation";

export async function saveDueSettingAction(data: unknown): Promise<{ error?: string }> {
  const session = await getSession();
  if (!session) return { error: "Log in and try again." };
  const input = dueSettingSchema.safeParse(data);
  if (!input.success) return { error: "Choose one of the options shown." };
  saveDueTimes(session.user.id, input.data.dueDates === "time");
  return {};
}
