import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, isNotNull, max, or } from "drizzle-orm";
import { db } from "@/db";
import { board, boardViewer, card, cardLabel, cardMember, checklistItem, comment, label, list, user } from "@/db/schema";
import type { Action } from "@/config/roles";
import { boardMembers, can, openBoard } from "./board-access";
import { getCard, touch } from "./boards";
import { quote, record } from "./changes";
import { isDoneList } from "./fun";

// As in boards.ts, every function takes the logged-in user's ID, and the board decides what
// they may do. False means it doesn't exist or they may not change it.

export const MAX_LABELS = 20;
export const MAX_ITEMS = 100;
export const MAX_COMMENTS = 500;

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

function getLabel(userId: string, id: string, action: Action) {
  const found = db.select().from(label).where(eq(label.id, id)).get();
  return found && can(userId, found.boardId, action) ? found : undefined;
}

export function createLabel(userId: string, boardId: string, { name, color }: LabelInput) {
  if (!can(userId, boardId, "manageLabels")) return false;
  if (db.select({ n: count() }).from(label).where(eq(label.boardId, boardId)).get()!.n >= MAX_LABELS) {
    return { error: `A board can have up to ${MAX_LABELS} labels. Delete one first.` };
  }
  db.insert(label).values({ id: randomUUID(), boardId, name, color }).run();
  record(userId, boardId, `added the label ${quote(name)}`);
  return true;
}

export function updateLabel(userId: string, id: string, { name, color }: LabelInput) {
  const found = getLabel(userId, id, "manageLabels");
  if (!found) return false;
  db.update(label).set({ name, color }).where(eq(label.id, id)).run();
  record(userId, found.boardId, `changed the label ${quote(name)}`);
  return true;
}

/** Also takes it off every card. */
export function deleteLabel(userId: string, id: string) {
  const found = getLabel(userId, id, "manageLabels");
  if (!found) return false;
  db.delete(label).where(eq(label.id, id)).run();
  record(userId, found.boardId, `deleted the label ${quote(found.name)}`);
  return true;
}

/** Puts a label on a card or takes it off. Both must be on the same board. */
export function setCardLabel(userId: string, cardId: string, { labelId, on }: { labelId: string; on: boolean }) {
  const target = getCard(userId, cardId, "editCards");
  if (!target || getLabel(userId, labelId, "editCards")?.boardId !== target.boardId) return false;
  if (on) db.insert(cardLabel).values({ cardId, labelId }).onConflictDoNothing().run();
  else db.delete(cardLabel).where(and(eq(cardLabel.cardId, cardId), eq(cardLabel.labelId, labelId))).run();
  touch(userId, target, `changed the labels on ${quote(target.title)}`);
  return true;
}

// ---- Checklists ----

const changedList = (userId: string, on: { id: string; boardId: string; title: string }) =>
  touch(userId, on, `changed the checklist on ${quote(on.title)}`);

function getItem(userId: string, id: string) {
  const item = db.select().from(checklistItem).where(eq(checklistItem.id, id)).get();
  const on = item && getCard(userId, item.cardId, "editCards");
  return on && { ...item, on };
}

export function addItem(userId: string, cardId: string, { text }: { text: string }) {
  const on = getCard(userId, cardId, "editCards");
  if (!on) return false;
  const { n, last } = db
    .select({ n: count(), last: max(checklistItem.position) })
    .from(checklistItem)
    .where(eq(checklistItem.cardId, cardId))
    .get()!;
  if (n >= MAX_ITEMS) return { error: `A checklist can have up to ${MAX_ITEMS} items.` };
  db.insert(checklistItem).values({ id: randomUUID(), cardId, text, position: (last ?? 0) + 1 }).run();
  changedList(userId, on);
  return true;
}

export function updateItem(userId: string, id: string, change: { text: string } | { done: boolean }) {
  const item = getItem(userId, id);
  if (!item) return false;
  db.update(checklistItem).set(change).where(eq(checklistItem.id, id)).run();
  if ("done" in change) touch(userId, item.on, `${change.done ? "ticked" : "unticked"} ${quote(item.text)} on ${quote(item.on.title)}`);
  else changedList(userId, item.on);
  return true;
}

export function deleteItem(userId: string, id: string) {
  const item = getItem(userId, id);
  if (!item) return false;
  db.delete(checklistItem).where(eq(checklistItem.id, id)).run();
  changedList(userId, item.on);
  return true;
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
  changedList(userId, item.on);
  return true;
}

// ---- Assigned people ----

/** Assigns someone to a card or takes them off. They must be on the card's board. */
export function setCardMember(userId: string, cardId: string, { memberId, on }: { memberId: string; on: boolean }) {
  const target = getCard(userId, cardId, "editCards");
  const member = target && boardMembers(target.boardId).find((m) => m.id === memberId);
  if (!member) return false;
  if (on) db.insert(cardMember).values({ cardId, userId: memberId }).onConflictDoNothing().run();
  else db.delete(cardMember).where(and(eq(cardMember.cardId, cardId), eq(cardMember.userId, memberId))).run();
  const who = memberId === userId ? "themselves" : member.name;
  touch(userId, target, on ? `assigned ${who} to ${quote(target.title)}` : `took ${who} off ${quote(target.title)}`);
  return true;
}

// ---- Comments ----

export function addComment(userId: string, cardId: string, { text }: { text: string }) {
  const on = getCard(userId, cardId, "editCards");
  if (!on) return false;
  if (db.select({ n: count() }).from(comment).where(eq(comment.cardId, cardId)).get()!.n >= MAX_COMMENTS) {
    return { error: `A card can have up to ${MAX_COMMENTS} comments.` };
  }
  db.insert(comment).values({ id: randomUUID(), cardId, userId, text, createdAt: new Date() }).run();
  touch(userId, on, `commented on ${quote(on.title)}`);
  return true;
}

/** For whoever wrote it, while they can still edit cards, and for the board's owner. */
export function deleteComment(userId: string, id: string) {
  const found = db.select().from(comment).where(eq(comment.id, id)).get();
  const on = found && getCard(userId, found.cardId, "editCards");
  if (!on || (found.userId !== userId && openBoard(userId, on.boardId)?.role !== "owner")) return false;
  db.delete(comment).where(eq(comment.id, id)).run();
  touch(userId, on, `deleted a comment on ${quote(on.title)}`);
  return true;
}

// ---- Due dates ----

/** Unfinished cards with a due date, earliest first, from every board this person owns or can edit. */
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
      /** The board owner's setting. */
      showTimes: user.dueTimes,
    })
    .from(card)
    .innerJoin(list, eq(card.listId, list.id))
    .innerJoin(board, eq(list.boardId, board.id))
    .innerJoin(user, eq(board.userId, user.id))
    .leftJoin(boardViewer, and(eq(boardViewer.boardId, board.id), eq(boardViewer.userId, userId)))
    .where(and(or(eq(board.userId, userId), eq(boardViewer.role, "editor")), isNotNull(card.dueDate)))
    .orderBy(asc(card.dueDate), asc(card.dueTime))
    .all()
    .filter((c) => !isDoneList(c.listName));
}

export type DueCard = ReturnType<typeof getDueCards>[number];
