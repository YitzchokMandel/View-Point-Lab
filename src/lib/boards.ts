import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, getTableColumns, isNull, max } from "drizzle-orm";
import { db } from "@/db";
import { board, card, cardLabel, checklistItem, image, label, list } from "@/db/schema";

// Every function takes the logged-in user's ID and only touches that person's
// boards. Someone else's board looks exactly like one that doesn't exist.
const owned = (userId: string, id: string) => and(eq(board.id, id), eq(board.userId, userId));

/** Undefined leaves a value as it is; null clears it. */
type BoardInput = { name: string; cover?: string | null; icon?: string | null };
type ListInput = { name: string; icon?: string | null };
type CardInput = {
  title: string;
  listId: string;
  sticker?: string | null;
  description?: string | null;
  dueDate?: string | null;
  dueTime?: string | null;
};

const boards = () =>
  db
    .select({ ...getTableColumns(board), coverImageId: image.id })
    .from(board)
    .leftJoin(image, and(eq(image.boardId, board.id), isNull(image.cardId)));

export function listBoards(userId: string) {
  return boards().where(eq(board.userId, userId)).orderBy(desc(board.createdAt)).all();
}

export function getBoard(userId: string, id: string) {
  return boards().where(owned(userId, id)).get();
}

export type Board = NonNullable<ReturnType<typeof getBoard>>;

export function createBoard(userId: string, input: BoardInput) {
  return db.insert(board).values({ ...input, id: randomUUID(), userId, createdAt: new Date() }).returning().get();
}

/** False if this person has no such board. */
export function updateBoard(userId: string, id: string, { name, cover, icon }: BoardInput) {
  return db.update(board).set({ name, cover, icon }).where(owned(userId, id)).run().changes > 0;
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

export function getCard(userId: string, id: string) {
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
    .select({ id: list.id, name: list.name, icon: list.icon })
    .from(list)
    .where(eq(list.boardId, boardId))
    .orderBy(asc(list.position))
    .all();
  const cards = db
    .select({
      id: card.id,
      listId: card.listId,
      title: card.title,
      sticker: card.sticker,
      description: card.description,
      dueDate: card.dueDate,
      dueTime: card.dueTime,
      imageId: image.id,
    })
    .from(card)
    .innerJoin(list, eq(card.listId, list.id))
    .leftJoin(image, eq(image.cardId, card.id))
    .where(eq(list.boardId, boardId))
    .orderBy(asc(card.position))
    .all();
  const labels = db
    .select({ cardId: cardLabel.cardId, labelId: cardLabel.labelId })
    .from(cardLabel)
    .innerJoin(label, eq(cardLabel.labelId, label.id))
    .where(eq(label.boardId, boardId))
    .all();
  const items = db
    .select({ id: checklistItem.id, cardId: checklistItem.cardId, text: checklistItem.text, done: checklistItem.done })
    .from(checklistItem)
    .innerJoin(card, eq(checklistItem.cardId, card.id))
    .innerJoin(list, eq(card.listId, list.id))
    .where(eq(list.boardId, boardId))
    .orderBy(asc(checklistItem.position))
    .all();
  const full = cards.map((c) => ({
    ...c,
    labelIds: labels.filter((l) => l.cardId === c.id).map((l) => l.labelId),
    checklist: items.filter((i) => i.cardId === c.id),
  }));
  return lists.map((l) => ({ ...l, cards: full.filter((c) => c.listId === l.id) }));
}

export type ListWithCards = ReturnType<typeof getLists>[number];
export type Card = ListWithCards["cards"][number];

/** The new list's ID, or undefined if this person has no such board. */
export function createList(userId: string, boardId: string, { name, icon }: ListInput) {
  if (!getBoard(userId, boardId)) return undefined;
  const last = db.select({ at: max(list.position) }).from(list).where(eq(list.boardId, boardId)).get();
  const id = randomUUID();
  db.insert(list).values({ id, boardId, name, icon, position: (last?.at ?? 0) + 1 }).run();
  return id;
}

export function updateList(userId: string, id: string, { name, icon }: ListInput) {
  if (!getList(userId, id)) return false;
  return db.update(list).set({ name, icon }).where(eq(list.id, id)).run().changes > 0;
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

/** Changes the card. A different list on the same board moves the card to the end of it. */
export function updateCard(userId: string, id: string, { listId, ...input }: CardInput) {
  const current = getCard(userId, id);
  if (!current || getList(userId, listId)?.boardId !== current.boardId) return false;
  const move = listId === current.listId ? {} : { listId, position: endOfList(listId) };
  // A time means nothing without a date.
  const dueTime = input.dueDate === null ? null : input.dueTime;
  return db.update(card).set({ ...input, dueTime, ...move }).where(eq(card.id, id)).run().changes > 0;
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
