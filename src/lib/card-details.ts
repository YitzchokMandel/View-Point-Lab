import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, isNotNull, max } from "drizzle-orm";
import { db } from "@/db";
import { board, card, cardLabel, checklistItem, label, list } from "@/db/schema";
import { getBoard, getCard } from "./boards";
import { isDoneList } from "./fun";

// As in boards.ts, every function takes the logged-in user's ID, and ownership
// comes from the board. False means this person has no such thing.

export const MAX_LABELS = 20;
export const MAX_ITEMS = 100;

// ---- Labels ----

export function getLabels(userId: string, boardId: string) {
  return db
    .select({ id: label.id, name: label.name, color: label.color })
    .from(label)
    .innerJoin(board, eq(label.boardId, board.id))
    .where(and(eq(label.boardId, boardId), eq(board.userId, userId)))
    .orderBy(asc(label.name))
    .all();
}

export type Label = ReturnType<typeof getLabels>[number];
type LabelInput = { name: string; color: string };

function getLabel(userId: string, id: string) {
  return db
    .select({ id: label.id, boardId: label.boardId })
    .from(label)
    .innerJoin(board, eq(label.boardId, board.id))
    .where(and(eq(label.id, id), eq(board.userId, userId)))
    .get();
}

export function createLabel(userId: string, boardId: string, { name, color }: LabelInput) {
  if (!getBoard(userId, boardId)) return false;
  if (getLabels(userId, boardId).length >= MAX_LABELS) {
    return { error: `A board can have up to ${MAX_LABELS} labels. Delete one first.` };
  }
  db.insert(label).values({ id: randomUUID(), boardId, name, color }).run();
  return true;
}

export function updateLabel(userId: string, id: string, { name, color }: LabelInput) {
  if (!getLabel(userId, id)) return false;
  return db.update(label).set({ name, color }).where(eq(label.id, id)).run().changes > 0;
}

/** Also takes it off every card. */
export function deleteLabel(userId: string, id: string) {
  if (!getLabel(userId, id)) return false;
  return db.delete(label).where(eq(label.id, id)).run().changes > 0;
}

/** Puts a label on a card or takes it off. Both must be on the same board. */
export function setCardLabel(userId: string, cardId: string, { labelId, on }: { labelId: string; on: boolean }) {
  const target = getCard(userId, cardId);
  if (!target || getLabel(userId, labelId)?.boardId !== target.boardId) return false;
  if (on) db.insert(cardLabel).values({ cardId, labelId }).onConflictDoNothing().run();
  else db.delete(cardLabel).where(and(eq(cardLabel.cardId, cardId), eq(cardLabel.labelId, labelId))).run();
  return true;
}

// ---- Checklists ----

function getItem(userId: string, id: string) {
  const item = db.select().from(checklistItem).where(eq(checklistItem.id, id)).get();
  return item && getCard(userId, item.cardId) ? item : undefined;
}

export function addItem(userId: string, cardId: string, { text }: { text: string }) {
  if (!getCard(userId, cardId)) return false;
  const { n, last } = db
    .select({ n: count(), last: max(checklistItem.position) })
    .from(checklistItem)
    .where(eq(checklistItem.cardId, cardId))
    .get()!;
  if (n >= MAX_ITEMS) return { error: `A checklist can have up to ${MAX_ITEMS} items.` };
  db.insert(checklistItem).values({ id: randomUUID(), cardId, text, position: (last ?? 0) + 1 }).run();
  return true;
}

export function updateItem(userId: string, id: string, change: { text: string } | { done: boolean }) {
  if (!getItem(userId, id)) return false;
  return db.update(checklistItem).set(change).where(eq(checklistItem.id, id)).run().changes > 0;
}

export function deleteItem(userId: string, id: string) {
  if (!getItem(userId, id)) return false;
  return db.delete(checklistItem).where(eq(checklistItem.id, id)).run().changes > 0;
}

/** Moves an item up (-1) or down (1). At either end it stays where it is. */
export function moveItem(userId: string, id: string, { by }: { by: -1 | 1 }) {
  const item = getItem(userId, id);
  if (!item) return false;
  db.transaction((tx) => {
    const items = tx
      .select({ id: checklistItem.id, position: checklistItem.position })
      .from(checklistItem)
      .where(eq(checklistItem.cardId, item.cardId))
      .orderBy(asc(checklistItem.position))
      .all();
    const other = items[items.findIndex((i) => i.id === id) + by];
    if (!other) return;
    tx.update(checklistItem).set({ position: other.position }).where(eq(checklistItem.id, id)).run();
    tx.update(checklistItem).set({ position: item.position }).where(eq(checklistItem.id, other.id)).run();
  });
  return true;
}

// ---- Due dates ----

/** Unfinished cards with a due date, earliest first, from all of this person's boards. */
export function getDueCards(userId: string) {
  return db
    .select({
      id: card.id,
      title: card.title,
      dueDate: card.dueDate,
      dueTime: card.dueTime,
      listName: list.name,
      boardId: board.id,
      boardName: board.name,
    })
    .from(card)
    .innerJoin(list, eq(card.listId, list.id))
    .innerJoin(board, eq(list.boardId, board.id))
    .where(and(eq(board.userId, userId), isNotNull(card.dueDate)))
    .orderBy(asc(card.dueDate), asc(card.dueTime))
    .all()
    .filter((c) => !isDoneList(c.listName));
}

export type DueCard = ReturnType<typeof getDueCards>[number];
