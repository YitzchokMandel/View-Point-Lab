import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, max, sql } from "drizzle-orm";
import { db } from "@/db";
import { board, card, cardLabel, cardMember, checklistItem, comment, image, label, list, user } from "@/db/schema";
import type { Action } from "@/config/roles";
import { boardMembers, boardRows, can } from "./board-access";
import { quote, record } from "./changes";
import { ring } from "./live";

// Every function takes the logged-in user's ID. Reading and deleting a board here is for its
// owner; other changes ask can() in board-access.ts. A refusal looks like a board that doesn't exist.
const owned = (userId: string, id: string) => and(eq(board.id, id), eq(board.userId, userId));

/** Undefined leaves a value as it is; null clears it. */
type BoardInput = { name: string; cover?: string | null; icon?: string | null };
type ListInput = { name: string; icon?: string | null };
type CardInput = {
  /** The version the person was looking at. Left out, it saves over any newer one. */
  version?: number;
  title: string;
  listId: string;
  sticker?: string | null;
  description?: string | null;
  dueDate?: string | null;
  dueTime?: string | null;
};

export function listBoards(userId: string) {
  return boardRows().where(eq(board.userId, userId)).orderBy(desc(board.createdAt)).all();
}

export function getBoard(userId: string, id: string) {
  return boardRows().where(owned(userId, id)).get();
}

export type Board = NonNullable<ReturnType<typeof getBoard>>;

export function createBoard(userId: string, input: BoardInput) {
  return db.insert(board).values({ ...input, id: randomUUID(), userId, createdAt: new Date() }).returning().get();
}

/** False if this person may not change its look. */
export function updateBoard(userId: string, id: string, { name, cover, icon }: BoardInput) {
  if (!can(userId, id, "changeLook")) return false;
  db.update(board).set({ name, cover, icon }).where(eq(board.id, id)).run();
  record(userId, id, "changed the board's name or look");
  return true;
}

/** For the owner only. */
export function deleteBoard(userId: string, id: string) {
  if (db.delete(board).where(owned(userId, id)).run().changes === 0) return false;
  ring(id);
  return true;
}

// ---- Lists and cards. What someone may do always comes from the board they sit on. ----

/** The list, if this person may do that on its board. */
function getList(userId: string, id: string, action: Action) {
  const found = db.select({ id: list.id, boardId: list.boardId, name: list.name }).from(list).where(eq(list.id, id)).get();
  return found && can(userId, found.boardId, action) ? found : undefined;
}

/** The card, if this person may do that on its board. */
export function getCard(userId: string, id: string, action: Action) {
  const found = db
    .select({ id: card.id, title: card.title, version: card.version, listId: card.listId, boardId: list.boardId })
    .from(card)
    .innerJoin(list, eq(card.listId, list.id))
    .where(eq(card.id, id))
    .get();
  return found && can(userId, found.boardId, action) ? found : undefined;
}

/** Notes who changed a card, and tells others on the board. */
export function touch(userId: string, { id, boardId }: { id: string; boardId: string }, text: string) {
  db.update(card).set({ changedBy: userId, changedAt: new Date() }).where(eq(card.id, id)).run();
  record(userId, boardId, text);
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
      version: card.version,
      changedAt: card.changedAt,
      changedBy: user.name,
      imageId: image.id,
    })
    .from(card)
    .innerJoin(list, eq(card.listId, list.id))
    .leftJoin(image, eq(image.cardId, card.id))
    .leftJoin(user, eq(card.changedBy, user.id))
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
  const assigned = db
    .select({ cardId: cardMember.cardId, userId: cardMember.userId })
    .from(cardMember)
    .innerJoin(card, eq(cardMember.cardId, card.id))
    .innerJoin(list, eq(card.listId, list.id))
    .where(eq(list.boardId, boardId))
    .all();
  const comments = db
    .select({
      id: comment.id,
      cardId: comment.cardId,
      userId: comment.userId,
      /** Null if the account was deleted. */
      author: user.name,
      text: comment.text,
      createdAt: comment.createdAt,
    })
    .from(comment)
    .innerJoin(card, eq(comment.cardId, card.id))
    .innerJoin(list, eq(card.listId, list.id))
    .leftJoin(user, eq(comment.userId, user.id))
    .where(eq(list.boardId, boardId))
    .orderBy(asc(comment.createdAt), sql`${comment}.rowid`)
    .all();
  const members = boardMembers(boardId);
  const full = cards.map((c) => ({
    ...c,
    labelIds: labels.filter((l) => l.cardId === c.id).map((l) => l.labelId),
    memberIds: members.filter((m) => assigned.some((a) => a.cardId === c.id && a.userId === m.id)).map((m) => m.id),
    checklist: items.filter((i) => i.cardId === c.id),
    comments: comments.filter((m) => m.cardId === c.id),
  }));
  return lists.map((l) => ({ ...l, cards: full.filter((c) => c.listId === l.id) }));
}

export type ListWithCards = ReturnType<typeof getLists>[number];
export type Card = ListWithCards["cards"][number];

/** The new list's ID, or undefined if this person may not add one. */
export function createList(userId: string, boardId: string, { name, icon }: ListInput) {
  if (!can(userId, boardId, "manageLists")) return undefined;
  const last = db.select({ at: max(list.position) }).from(list).where(eq(list.boardId, boardId)).get();
  const id = randomUUID();
  db.insert(list).values({ id, boardId, name, icon, position: (last?.at ?? 0) + 1 }).run();
  record(userId, boardId, `added the list ${quote(name)}`);
  return id;
}

export function updateList(userId: string, id: string, { name, icon }: ListInput) {
  const found = getList(userId, id, "manageLists");
  if (!found) return false;
  db.update(list).set({ name, icon }).where(eq(list.id, id)).run();
  record(userId, found.boardId, `changed the list ${quote(name)}`);
  return true;
}

/** Also deletes the list's cards, so a list that holds any needs permission for both. */
export function deleteList(userId: string, id: string) {
  const found = getList(userId, id, "manageLists");
  if (!found) return false;
  const holdsCards = !!db.select({ id: card.id }).from(card).where(eq(card.listId, id)).get();
  if (holdsCards && !can(userId, found.boardId, "deleteCards")) {
    return { error: "You can only delete empty lists on this board. Move the cards out first." };
  }
  db.delete(list).where(eq(list.id, id)).run();
  record(userId, found.boardId, `deleted the list ${quote(found.name)}`);
  return true;
}

/** The new card's ID, or undefined if this person has no such list. */
export function createCard(userId: string, listId: string, title: string) {
  const target = getList(userId, listId, "editCards");
  if (!target) return undefined;
  const id = randomUUID();
  db.insert(card).values({ id, listId, title, position: endOfList(listId) }).run();
  touch(userId, { id, boardId: target.boardId }, `added ${quote(title)}`);
  return id;
}

/** Changes the card. A different list on the same board moves the card to the end of it. */
export function updateCard(userId: string, id: string, { listId, version, ...input }: CardInput) {
  const current = getCard(userId, id, "editCards");
  const target = getList(userId, listId, "editCards");
  if (!current || target?.boardId !== current.boardId) return false;
  if (version !== undefined && version !== current.version) {
    return { error: "Someone changed this card while you had it open. Nothing has been saved yet.", clash: true as const };
  }
  const move = listId === current.listId ? {} : { listId, position: endOfList(listId) };
  // A time means nothing without a date.
  const dueTime = input.dueDate === null ? null : input.dueTime;
  db.update(card).set({ ...input, dueTime, ...move, version: current.version + 1 }).where(eq(card.id, id)).run();
  const title = quote(input.title);
  touch(userId, current, target.id === current.listId ? `changed ${title}` : `moved ${title} to ${target.name}`);
  return true;
}

/** Puts a card just before another one, or at the end of the list if that card is gone or null. */
export function moveCard(
  userId: string,
  id: string,
  { listId, beforeId }: { listId: string; beforeId: string | null },
) {
  const current = getCard(userId, id, "editCards");
  const target = getList(userId, listId, "editCards");
  if (!current || target?.boardId !== current.boardId) return false;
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
  if (listId === current.listId) {
    record(userId, current.boardId, `reordered cards in ${target.name}`);
    return true;
  }
  db.update(card).set({ version: sql`${card.version} + 1` }).where(eq(card.id, id)).run();
  touch(userId, current, `moved ${quote(current.title)} to ${target.name}`);
  return true;
}

export function deleteCard(userId: string, id: string) {
  const found = getCard(userId, id, "deleteCards");
  if (!found) return false;
  db.delete(card).where(eq(card.id, id)).run();
  record(userId, found.boardId, `deleted ${quote(found.title)}`);
  return true;
}
