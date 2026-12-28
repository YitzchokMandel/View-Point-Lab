import "server-only";
import { and, asc, eq, getTableColumns, isNull } from "drizzle-orm";
import { db } from "@/db";
import { board, boardViewer, image, user } from "@/db/schema";
import type { Action, Allowed } from "@/config/roles";

// The one place that decides who may see or change a board. Owners can do everything,
// editors can work on cards plus whatever the owner switched on, and viewers can only look.

/** What people may know about each other. Never add an email or phone number here. */
export const person = { id: user.id, name: user.name, username: user.displayUsername };
export type Person = { id: string; name: string; username: string | null };

export const boardRows = () =>
  db
    .select({ ...getTableColumns(board), coverImageId: image.id })
    .from(board)
    .leftJoin(image, and(eq(image.boardId, board.id), isNull(image.cardId)));

const everything = (on: boolean): Allowed => ({
  editCards: on,
  deleteCards: on,
  manageLists: on,
  manageLabels: on,
  changeLook: on,
});

/** The board with this person's role and what it allows, or undefined if they may not see it. */
export function openBoard(userId: string, boardId: string) {
  const found = boardRows().where(eq(board.id, boardId)).get();
  if (!found) return undefined;
  if (found.userId === userId) return { role: "owner" as const, board: found, allowed: everything(true) };
  const seat = db
    .select({ role: boardViewer.role, since: boardViewer.createdAt })
    .from(boardViewer)
    .where(and(eq(boardViewer.boardId, boardId), eq(boardViewer.userId, userId)))
    .get();
  if (!seat) return undefined;
  const { deleteCards, manageLists, manageLabels, changeLook } = found;
  return {
    ...seat,
    board: found,
    owner: db.select(person).from(user).where(eq(user.id, found.userId)).get()!,
    allowed:
      seat.role === "editor"
        ? { editCards: true, deleteCards, manageLists, manageLabels, changeLook }
        : everything(false),
  };
}

export type OpenBoard = NonNullable<ReturnType<typeof openBoard>>;

/** Everyone who can see the board, owner first. Check that the person asking may see it too. */
export function boardMembers(boardId: string): Person[] {
  const owner = db.select(person).from(board).innerJoin(user, eq(board.userId, user.id)).where(eq(board.id, boardId)).all();
  const others = db
    .select(person)
    .from(boardViewer)
    .innerJoin(user, eq(boardViewer.userId, user.id))
    .where(eq(boardViewer.boardId, boardId))
    .orderBy(asc(user.name))
    .all();
  return [...owner, ...others];
}

export function can(userId: string, boardId: string, action: Action) {
  return openBoard(userId, boardId)?.allowed[action] === true;
}
