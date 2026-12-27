import "server-only";
import { refresh } from "next/cache";
import { z } from "zod";
import { getSession } from "./session";

/** A clash means someone else changed it first. */
type Problem = { error: string; clash?: true };
export type Result = Problem | { error?: undefined; id: string };

export const LOGGED_OUT = { error: "Log in and try again." };
const GONE = { error: "We can't find that, or you can't change it any more. Refresh the page." };

/** Shared steps: check the login, the ID and the input, make the change, then refresh the page. */
export async function change<T>(
  id: unknown,
  schema: z.ZodType<T>,
  data: unknown,
  run: (userId: string, id: string, input: T) => boolean | Problem,
): Promise<Result> {
  const session = await getSession();
  if (!session) return LOGGED_OUT;
  const target = z.string().safeParse(id);
  if (!target.success) return GONE;
  const input = schema.safeParse(data);
  if (!input.success) return { error: input.error.issues[0].message };
  const done = run(session.user.id, target.data, input.data);
  if (!done) return GONE;
  if (done !== true) return done;
  refresh();
  return { id: target.data };
}
