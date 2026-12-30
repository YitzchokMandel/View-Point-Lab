import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, count, eq, getTableColumns, inArray, isNull, notInArray, or, type SQL } from "drizzle-orm";
import { db } from "@/db";
import { accessRequest, block, board, boardViewer, image, rateLimit, user } from "@/db/schema";
import type { Role, Switches } from "@/config/roles";
import { type Person, person } from "./board-access";
import { listBoards } from "./boards";
import { ring } from "./live";
import type { Seat } from "./validation";

// Who a board is shared with, and in which role. Only the owner decides that, so giving,
// changing and removing access here always checks for the owner. See board-access.ts for what roles allow.

type Problem = { error: string };
const CANT_ADD = { error: "You can't add this person." };
const CANT_ASK = { error: "You can't ask this person right now." };

// ---- Looking at boards ----

export function listSharedBoards(userId: string) {
  return db
    .select({ ...getTableColumns(board), coverImageId: image.id, ownerName: user.name, role: boardViewer.role })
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

const ownsAll = (ownerId: string, boards: { boardId: string }[]) => {
  const own = new Set(listBoards(ownerId).map((b) => b.id));
  return boards.length > 0 && boards.every((b) => own.has(b.boardId));
};

const ownBoards = (ownerId: string) => db.select({ id: board.id }).from(board).where(eq(board.userId, ownerId));
const viewing = (ownerId: string, viewerId: string) =>
  and(eq(boardViewer.userId, viewerId), inArray(boardViewer.boardId, ownBoards(ownerId)));

const isViewer = (ownerId: string, viewerId: string) =>
  !!db.select({ id: boardViewer.boardId }).from(boardViewer).where(viewing(ownerId, viewerId)).get();

/** Check that the boards belong to the owner first. */
function give(viewerId: string, boards: Seat[]) {
  const createdAt = new Date();
  for (const { boardId, role, switches } of boards) {
    db.insert(boardViewer)
      .values({ boardId, userId: viewerId, role, createdAt })
      .onConflictDoUpdate({ target: [boardViewer.boardId, boardViewer.userId], set: { role } })
      .run();
    if (switches) db.update(board).set(switches).where(eq(board.id, boardId)).run();
    ring(boardId);
  }
}

/** Ends access, and tells the open pages at once. False if there was nothing to end. */
function takeAway(which: SQL | undefined) {
  const ended = db.delete(boardViewer).where(which).returning({ boardId: boardViewer.boardId }).all();
  for (const { boardId } of ended) ring(boardId);
  return ended.length > 0;
}

const deleteRequest = (fromId: string, toId: string) =>
  db.delete(accessRequest).where(and(eq(accessRequest.fromId, fromId), eq(accessRequest.toId, toId))).run().changes > 0;

export function addPerson(ownerId: string, { username, boards }: { username: string; boards: Seat[] }) {
  if (!ownsAll(ownerId, boards)) return false;
  const found = lookUp(ownerId, username);
  if ("error" in found) return found;
  if (isBlocked(ownerId, found.id)) return CANT_ADD;
  db.transaction(() => {
    give(found.id, boards);
    deleteRequest(found.id, ownerId); // Nothing left to ask for.
  });
  return true;
}

/** Replaces someone's boards and roles. They must already have access to something. */
export function setBoards(ownerId: string, viewerId: string, { boards }: { boards: Seat[] }) {
  if (!ownsAll(ownerId, boards) || !isViewer(ownerId, viewerId)) return false;
  db.transaction(() => {
    const keep = boards.map((b) => b.boardId);
    takeAway(and(viewing(ownerId, viewerId), notInArray(boardViewer.boardId, keep)));
    give(viewerId, boards);
  });
  return true;
}

/** Changes someone's role on one board they can already see. */
export function setRole(ownerId: string, viewerId: string, seat: Seat) {
  const has = db
    .select({ id: boardViewer.boardId })
    .from(boardViewer)
    .where(and(viewing(ownerId, viewerId), eq(boardViewer.boardId, seat.boardId)))
    .get();
  if (!has) return false;
  db.transaction(() => give(viewerId, [seat]));
  return true;
}

/** Decides what every editor on a board may do. */
export function setSwitches(ownerId: string, boardId: string, switches: Switches) {
  const saved = db.update(board).set(switches).where(and(eq(board.id, boardId), eq(board.userId, ownerId))).run();
  if (saved.changes === 0) return false;
  ring(boardId);
  return true;
}

export function removePerson(ownerId: string, viewerId: string) {
  return takeAway(viewing(ownerId, viewerId));
}

export function removeFromBoard(ownerId: string, viewerId: string, { boardId }: { boardId: string }) {
  return takeAway(and(viewing(ownerId, viewerId), eq(boardViewer.boardId, boardId)));
}

/** For viewers: gives up access to one board. */
export function leaveBoard(userId: string, boardId: string) {
  return takeAway(and(eq(boardViewer.userId, userId), eq(boardViewer.boardId, boardId)));
}

// ---- Requests ----

type Ask = { username: string; role: Role; message?: string | null };

export function askForAccess(fromId: string, { username, role, message }: Ask) {
  const found = lookUp(fromId, username);
  if ("error" in found) return found;
  if (isBlocked(fromId, found.id)) return CANT_ASK;
  const request = { role, message: message ?? null, status: "waiting" as const, createdAt: new Date() };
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

export function approveRequest(ownerId: string, fromId: string, { boards }: { boards: Seat[] }) {
  if (!ownsAll(ownerId, boards)) return false;
  return db.transaction((tx) => {
    // Deleting it first proves they really asked, and that it wasn't cancelled.
    if (tx.delete(accessRequest).where(waiting(fromId, ownerId)).run().changes === 0) return false;
    give(fromId, boards);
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
    takeAway(or(viewing(userId, otherId), viewing(otherId, userId)));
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
    .select({ ...person, message: accessRequest.message, role: accessRequest.role })
    .from(accessRequest)
    .innerJoin(user, eq(accessRequest.fromId, user.id))
    .where(and(eq(accessRequest.toId, userId), eq(accessRequest.status, "waiting")))
    .orderBy(asc(accessRequest.createdAt))
    .all();
}

export function listMyRequests(userId: string) {
  return db
    .select({ ...person, status: accessRequest.status, role: accessRequest.role })
    .from(accessRequest)
    .innerJoin(user, eq(accessRequest.toId, user.id))
    .where(eq(accessRequest.fromId, userId))
    .orderBy(asc(accessRequest.createdAt))
    .all();
}

/** Everyone who can see at least one of this person's boards, with their role on each. */
export function listViewers(ownerId: string) {
  const rows = db
    .select({ ...person, boardId: boardViewer.boardId, role: boardViewer.role })
    .from(boardViewer)
    .innerJoin(board, eq(boardViewer.boardId, board.id))
    .innerJoin(user, eq(boardViewer.userId, user.id))
    .where(eq(board.userId, ownerId))
    .orderBy(asc(user.name))
    .all();
  const people = new Map<string, Person & { roles: Record<string, Role> }>();
  for (const { boardId, role, ...who } of rows) {
    const entry = people.get(who.id) ?? { ...who, roles: {} };
    entry.roles[boardId] = role;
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
