import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, max } from "drizzle-orm";
import { db } from "@/db";
import { board, card, list } from "@/db/schema";

// Every function takes the logged-in user's ID and only touches that person's
// boards. Someone else's board looks exactly like one that doesn't exist.
const owned = (userId: string, id: string) => and(eq(board.id, id), eq(board.userId, userId));

export function listBoards(userId: string) {
  return db.select().from(board).where(eq(board.userId, userId)).orderBy(desc(board.createdAt)).all();
}

export function getBoard(userId: string, id: string) {
  return db.select().from(board).where(owned(userId, id)).get();
}

export function createBoard(userId: string, name: string) {
  return db.insert(board).values({ id: randomUUID(), userId, name, createdAt: new Date() }).returning().get();
}

/** False if this person has no such board. */
export function renameBoard(userId: string, id: string, name: string) {
  return db.update(board).set({ name }).where(owned(userId, id)).run().changes > 0;
}

/** False if this person has no such board. */
export function deleteBoard(userId: string, id: string) {
  return db.delete(board).where(owned(userId, id)).run().changes > 0;
}

// ---- Lists and cards. Ownership always comes from the board they sit on. ----

function getList(userId: string, id: string) {
  return db
    .select({ id: list.id, boardId: list.boardId })
    .from(list)
    .innerJoin(board, eq(list.boardId, board.id))
    .where(and(eq(list.id, id), eq(board.userId, userId)))
    .get();
}

function getCard(userId: string, id: string) {
  return db
    .select({ id: card.id, listId: card.listId, boardId: list.boardId })
    .from(card)
    .innerJoin(list, eq(card.listId, list.id))
    .innerJoin(board, eq(list.boardId, board.id))
    .where(and(eq(card.id, id), eq(board.userId, userId)))
    .get();
}

function endOfList(listId: string) {
  const last = db.select({ at: max(card.position) }).from(card).where(eq(card.listId, listId)).get();
  return (last?.at ?? 0) + 1;
}

/** The board's lists in order, each with its cards. Empty if this person has no such board. */
export function getLists(userId: string, boardId: string) {
  if (!getBoard(userId, boardId)) return [];
  const lists = db
    .select({ id: list.id, name: list.name })
    .from(list)
    .where(eq(list.boardId, boardId))
    .orderBy(asc(list.position))
    .all();
  const cards = db
    .select({ id: card.id, listId: card.listId, title: card.title })
    .from(card)
    .innerJoin(list, eq(card.listId, list.id))
    .where(eq(list.boardId, boardId))
    .orderBy(asc(card.position))
    .all();
  return lists.map((l) => ({ ...l, cards: cards.filter((c) => c.listId === l.id) }));
}

export type ListWithCards = ReturnType<typeof getLists>[number];

/** The new list's ID, or undefined if this person has no such board. */
export function createList(userId: string, boardId: string, name: string) {
  if (!getBoard(userId, boardId)) return undefined;
  const last = db.select({ at: max(list.position) }).from(list).where(eq(list.boardId, boardId)).get();
  const id = randomUUID();
  db.insert(list).values({ id, boardId, name, position: (last?.at ?? 0) + 1 }).run();
  return id;
}

export function renameList(userId: string, id: string, name: string) {
  if (!getList(userId, id)) return false;
  return db.update(list).set({ name }).where(eq(list.id, id)).run().changes > 0;
}

/** Also deletes the list's cards. */
export function deleteList(userId: string, id: string) {
  if (!getList(userId, id)) return false;
  return db.delete(list).where(eq(list.id, id)).run().changes > 0;
}

/** The new card's ID, or undefined if this person has no such list. */
export function createCard(userId: string, listId: string, title: string) {
  if (!getList(userId, listId)) return undefined;
  const id = randomUUID();
  db.insert(card).values({ id, listId, title, position: endOfList(listId) }).run();
  return id;
}

/** Changes the title. A different list on the same board moves the card to the end of it. */
export function updateCard(userId: string, id: string, { title, listId }: { title: string; listId: string }) {
  const current = getCard(userId, id);
  if (!current || getList(userId, listId)?.boardId !== current.boardId) return false;
  const move = listId === current.listId ? {} : { listId, position: endOfList(listId) };
  return db.update(card).set({ title, ...move }).where(eq(card.id, id)).run().changes > 0;
}

/** Puts a card just before another one, or at the end of the list if that card is gone or null. */
export function moveCard(
  userId: string,
  id: string,
  { listId, beforeId }: { listId: string; beforeId: string | null },
) {
  const current = getCard(userId, id);
  if (!current || getList(userId, listId)?.boardId !== current.boardId) return false;
  if (beforeId === id) return true;
  db.transaction((tx) => {
    const order = tx
      .select({ id: card.id })
      .from(card)
      .where(eq(card.listId, listId))
      .orderBy(asc(card.position))
      .all()
      .map((c) => c.id)
      .filter((other) => other !== id);
    const at = beforeId === null ? -1 : order.indexOf(beforeId);
    order.splice(at === -1 ? order.length : at, 0, id);
    order.forEach((cardId, i) => {
      tx.update(card).set({ listId, position: i + 1 }).where(eq(card.id, cardId)).run();
    });
  });
  return true;
}

export function deleteCard(userId: string, id: string) {
  if (!getCard(userId, id)) return false;
  return db.delete(card).where(eq(card.id, id)).run().changes > 0;
}
