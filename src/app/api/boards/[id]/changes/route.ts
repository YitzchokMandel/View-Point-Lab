import { fail } from "@/lib/api";
import { auth } from "@/lib/auth";
import { getChanges } from "@/lib/changes";

/** What changed on a board since ?after=ID. Open boards ask this every few seconds. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await auth.api.getSession({ headers: request.headers });
  const after = Number(new URL(request.url).searchParams.get("after") ?? 0);
  if (!Number.isSafeInteger(after) || after < 0) return fail(400, "That isn't a change we know.");
  const found = session && getChanges(session.user.id, (await params).id, after);
  // The same answer for strangers and for missing boards.
  if (!found) return fail(404, "We can't find that board.");
  return Response.json(found, { headers: { "Cache-Control": "private, no-store" } });
}
