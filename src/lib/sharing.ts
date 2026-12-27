import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, getTableColumns, inArray, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { accessRequest, block, board, boardViewer, image, rateLimit, user } from "@/db/schema";
import { getBoard, listBoards } from "./boards";

// Sharing lets someone look at a board and nothing more. The functions that change
// boards live elsewhere and only ever accept the owner.

/** What people may know about each other. Never add an email or phone number here. */
const person = { id: user.id, name: user.name, username: user.displayUsername };
export type Person = { id: string; name: string; username: string | null };

type Problem = { error: string };
const CANT_ADD = { error: "You can't add this person." };
const CANT_ASK = { error: "You can't ask this person right now." };

// ---- Looking at boards ----

/** The board and this person's role, or undefined if they may not see it. */
export function openBoard(userId: string, boardId: string) {
  const own = getBoard(userId, boardId);
  if (own) return { role: "owner" as const, board: own };
  const owner = db
    .select(person)
    .from(boardViewer)
    .innerJoin(board, eq(boardViewer.boardId, board.id))
    .innerJoin(user, eq(board.userId, user.id))
    .where(and(eq(boardViewer.boardId, boardId), eq(boardViewer.userId, userId)))
    .get();
  const shared = owner && getBoard(owner.id, boardId);
  return shared && { role: "viewer" as const, board: shared, owner };
}

export function listSharedBoards(userId: string) {
  return db
    .select({ ...getTableColumns(board), coverImageId: image.id, ownerName: user.name })
    .from(boardViewer)
    .innerJoin(board, eq(boardViewer.boardId, board.id))
    .innerJoin(user, eq(board.userId, user.id))
    .leftJoin(image, and(eq(image.boardId, board.id), isNull(image.cardId)))
    .where(eq(boardViewer.userId, userId))
    .orderBy(asc(user.name), asc(board.name))
    .all();
}

// ---- Finding people ----

export const MAX_LOOKUPS = 20;
const LOOKUP_WINDOW = 10 * 60 * 1000;

/** Finds someone by username. Limited, so nobody can test long lists of names. */
function lookUp(userId: string, username: string, now = Date.now()): Person | Problem {
  const key = `people:${userId}`;
  const used = db.select().from(rateLimit).where(eq(rateLimit.key, key)).get();
  const isFresh = !used || used.lastRequest + LOOKUP_WINDOW <= now;
  if (!isFresh && used.count >= MAX_LOOKUPS) return { error: "You've tried a lot of usernames. Wait 10 minutes and try again." };
  const next = isFresh ? { count: 1, lastRequest: now } : { count: used.count + 1 };
  if (used) db.update(rateLimit).set(next).where(eq(rateLimit.key, key)).run();
  else db.insert(rateLimit).values({ id: randomUUID(), key, count: 1, lastRequest: now }).run();

  const found = db.select(person).from(user).where(eq(user.username, username)).get();
  if (!found) return { error: "We can't find that username. Check the spelling." };
  if (found.id === userId) return { error: "That's your own username." };
  return found;
}

/** True if either person has blocked the other. */
function isBlocked(a: string, b: string) {
  return !!db
    .select({ id: block.blockerId })
    .from(block)
    .where(or(and(eq(block.blockerId, a), eq(block.blockedId, b)), and(eq(block.blockerId, b), eq(block.blockedId, a))))
    .get();
}

// ---- Giving and taking away access ----

const ownsAll = (ownerId: string, boardIds: string[]) => {
  const own = new Set(listBoards(ownerId).map((b) => b.id));
  return boardIds.length > 0 && boardIds.every((id) => own.has(id));
};

const ownBoards = (ownerId: string) => db.select({ id: board.id }).from(board).where(eq(board.userId, ownerId));
const viewing = (ownerId: string, viewerId: string) =>
  and(eq(boardViewer.userId, viewerId), inArray(boardViewer.boardId, ownBoards(ownerId)));

const isViewer = (ownerId: string, viewerId: string) =>
  !!db.select({ id: boardViewer.boardId }).from(boardViewer).where(viewing(ownerId, viewerId)).get();

function give(viewerId: string, boardIds: string[]) {
  const createdAt = new Date();
  db.insert(boardViewer)
    .values([...new Set(boardIds)].map((boardId) => ({ boardId, userId: viewerId, createdAt })))
    .onConflictDoNothing()
    .run();
}

const deleteRequest = (fromId: string, toId: string) =>
  db.delete(accessRequest).where(and(eq(accessRequest.fromId, fromId), eq(accessRequest.toId, toId))).run().changes > 0;

export function addPerson(ownerId: string, { username, boardIds }: { username: string; boardIds: string[] }) {
  if (!ownsAll(ownerId, boardIds)) return false;
  const found = lookUp(ownerId, username);
  if ("error" in found) return found;
  if (isBlocked(ownerId, found.id)) return CANT_ADD;
  db.transaction(() => {
    give(found.id, boardIds);
    deleteRequest(found.id, ownerId); // Nothing left to ask for.
  });
  return true;
}

/** Changes which boards an existing viewer can see. */
export function setBoards(ownerId: string, viewerId: string, { boardIds }: { boardIds: string[] }) {
  if (!ownsAll(ownerId, boardIds) || !isViewer(ownerId, viewerId)) return false;
  db.transaction(() => {
    db.delete(boardViewer).where(viewing(ownerId, viewerId)).run();
    give(viewerId, boardIds);
  });
  return true;
}

export function removePerson(ownerId: string, viewerId: string) {
  return db.delete(boardViewer).where(viewing(ownerId, viewerId)).run().changes > 0;
}

export function removeFromBoard(ownerId: string, viewerId: string, { boardId }: { boardId: string }) {
  return (
    db.delete(boardViewer).where(and(viewing(ownerId, viewerId), eq(boardViewer.boardId, boardId))).run().changes > 0
  );
}

/** For viewers: gives up access to one board. */
export function leaveBoard(userId: string, boardId: string) {
  return (
    db.delete(boardViewer).where(and(eq(boardViewer.userId, userId), eq(boardViewer.boardId, boardId))).run().changes > 0
  );
}

// ---- Requests ----

export function askForAccess(fromId: string, { username, message }: { username: string; message?: string | null }) {
  const found = lookUp(fromId, username);
  if ("error" in found) return found;
  if (isBlocked(fromId, found.id)) return CANT_ASK;
  const request = { message: message ?? null, status: "waiting" as const, createdAt: new Date() };
  const saved = db
    .insert(accessRequest)
    .values({ fromId, toId: found.id, ...request })
    .onConflictDoUpdate({
      target: [accessRequest.fromId, accessRequest.toId],
      set: request,
      setWhere: eq(accessRequest.status, "declined"),
    })
    .run();
  return saved.changes > 0 || { error: "You've already asked this person. Wait for their answer." };
}

const waiting = (fromId: string, toId: string) =>
  and(eq(accessRequest.fromId, fromId), eq(accessRequest.toId, toId), eq(accessRequest.status, "waiting"));

export function approveRequest(ownerId: string, fromId: string, { boardIds }: { boardIds: string[] }) {
  if (!ownsAll(ownerId, boardIds)) return false;
  return db.transaction((tx) => {
    // Deleting it first proves they really asked, and that it wasn't cancelled.
    if (tx.delete(accessRequest).where(waiting(fromId, ownerId)).run().changes === 0) return false;
    give(fromId, boardIds);
    return true;
  });
}

export function declineRequest(ownerId: string, fromId: string) {
  return db.update(accessRequest).set({ status: "declined" }).where(waiting(fromId, ownerId)).run().changes > 0;
}

/** For the person who asked: cancels a request, or clears a declined one. */
export function dropRequest(fromId: string, toId: string) {
  return deleteRequest(fromId, toId);
}

// ---- Blocking ----

/** Ends all sharing and requests between two people, in both directions. */
export function blockPerson(userId: string, otherId: string) {
  const asked = db.select().from(accessRequest).where(waiting(otherId, userId)).get();
  if (!asked && !isViewer(userId, otherId) && !isViewer(otherId, userId)) return false;
  db.transaction((tx) => {
    tx.insert(block).values({ blockerId: userId, blockedId: otherId, createdAt: new Date() }).onConflictDoNothing().run();
    tx.delete(boardViewer).where(or(viewing(userId, otherId), viewing(otherId, userId))).run();
    deleteRequest(otherId, userId);
    deleteRequest(userId, otherId);
  });
  return true;
}

/** Lets them ask again. It doesn't bring back any access. */
export function unblockPerson(userId: string, otherId: string) {
  return db.delete(block).where(and(eq(block.blockerId, userId), eq(block.blockedId, otherId))).run().changes > 0;
}

// ---- Lists for the People page. Each shows only this person's own side. ----

export function countWaiting(userId: string) {
  return db
    .select({ n: count() })
    .from(accessRequest)
    .where(and(eq(accessRequest.toId, userId), eq(accessRequest.status, "waiting")))
    .get()!.n;
}

export function listWaiting(userId: string) {
  return db
    .select({ ...person, message: accessRequest.message })
    .from(accessRequest)
    .innerJoin(user, eq(accessRequest.fromId, user.id))
    .where(and(eq(accessRequest.toId, userId), eq(accessRequest.status, "waiting")))
    .orderBy(asc(accessRequest.createdAt))
    .all();
}

export function listMyRequests(userId: string) {
  return db
    .select({ ...person, status: accessRequest.status })
    .from(accessRequest)
    .innerJoin(user, eq(accessRequest.toId, user.id))
    .where(eq(accessRequest.fromId, userId))
    .orderBy(asc(accessRequest.createdAt))
    .all();
}

/** Everyone who can see at least one of this person's boards, and which ones. */
export function listViewers(ownerId: string) {
  const rows = db
    .select({ ...person, boardId: boardViewer.boardId })
    .from(boardViewer)
    .innerJoin(board, eq(boardViewer.boardId, board.id))
    .innerJoin(user, eq(boardViewer.userId, user.id))
    .where(eq(board.userId, ownerId))
    .orderBy(asc(user.name))
    .all();
  const people = new Map<string, Person & { boardIds: string[] }>();
  for (const { boardId, ...who } of rows) {
    const entry = people.get(who.id) ?? { ...who, boardIds: [] };
    entry.boardIds.push(boardId);
    people.set(who.id, entry);
  }
  return [...people.values()];
}

export function listBlocked(userId: string) {
  return db
    .select(person)
    .from(block)
    .innerJoin(user, eq(block.blockedId, user.id))
    .where(eq(block.blockerId, userId))
    .orderBy(asc(user.name))
    .all();
}
