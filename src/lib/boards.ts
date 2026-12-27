import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { board } from "@/db/schema";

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
