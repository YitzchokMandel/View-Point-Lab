import "server-only";
import { and, asc, eq, gt, gte, lt, max } from "drizzle-orm";
import { db } from "@/db";
import { boardChange, user } from "@/db/schema";
import { type OpenBoard, openBoard } from "./board-access";
import { ring } from "./live";

// Recent changes, for telling people on a shared board what just happened.
// This isn't a history: anything older than a day is deleted.

const DAY = 24 * 60 * 60 * 1000;

/** Quotes a title, shortened to fit in a pop-up. */
export const quote = (title: string) => `"${title.length > 60 ? `${title.slice(0, 60).trimEnd()}…` : title}"`;

/** The text follows the person's name, as in "Bob Test" + "moved ...". */
export function record(userId: string, boardId: string, text: string) {
  const now = Date.now();
  db.delete(boardChange).where(lt(boardChange.createdAt, new Date(now - DAY))).run();
  db.insert(boardChange).values({ boardId, userId, text, createdAt: new Date(now) }).run();
  ring(boardId);
}

export function latestChange(boardId: string) {
  return db.select({ id: max(boardChange.id) }).from(boardChange).where(eq(boardChange.boardId, boardId)).get()?.id ?? 0;
}

/** Changes when this person's role or what it allows does. */
export const accessKey = ({ role, allowed }: OpenBoard) =>
  [role, ...Object.entries(allowed).filter(([, on]) => on).map(([action]) => action)].join(" ");

/** What happened after a change this person has already seen. Undefined if they may not see the board. */
export function getChanges(userId: string, boardId: string, after: number) {
  const opened = openBoard(userId, boardId);
  if (!opened) return undefined;
  // Nobody is told what happened before the board was shared with them.
  const joined = opened.role === "owner" ? 0 : opened.since.getTime();
  const rows = db
    .select({ id: boardChange.id, userId: boardChange.userId, name: user.name, text: boardChange.text })
    .from(boardChange)
    .innerJoin(user, eq(boardChange.userId, user.id))
    .where(
      and(
        eq(boardChange.boardId, boardId),
        gt(boardChange.id, after),
        gte(boardChange.createdAt, new Date(Math.max(joined, Date.now() - DAY))),
      ),
    )
    .orderBy(asc(boardChange.id))
    .limit(200)
    .all();
  return {
    latest: rows.at(-1)?.id ?? after,
    access: accessKey(opened),
    changes: rows.filter((r) => r.userId !== userId).map(({ name, text }) => ({ name, text })),
  };
}
