import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { board, boardViewer, image } from "@/db/schema";
import { getBoard, getCard } from "./boards";

export const MAX_IMAGES = 100;
const MAX_PIXELS = 50_000_000;
const MAX_SIDE = 1600;

/** Only JPEG, PNG and WebP, judged by the file's first bytes and never by its name. */
function isPhoto(file: Buffer) {
  return (
    file.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ||
    file.subarray(0, 8).equals(Buffer.from("\x89PNG\r\n\x1a\n", "latin1")) ||
    (file.toString("latin1", 0, 4) === "RIFF" && file.toString("latin1", 8, 12) === "WEBP")
  );
}

/**
 * Redraws the picture as a WebP of a sensible size, or returns null if it isn't a real picture.
 * Redrawing also drops hidden details, such as where a photo was taken.
 */
export async function cleanImage(file: Buffer) {
  if (!isPhoto(file)) return null;
  try {
    return await sharp(file, { limitInputPixels: MAX_PIXELS })
      .rotate() // Turn it the right way up before the camera's notes are dropped.
      .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch {
    return null;
  }
}

export type ImageTarget = { boardId: string } | { cardId: string };

/** The board and card a picture would go on, or undefined if they aren't this person's. */
export function findTarget(userId: string, target: ImageTarget) {
  if ("cardId" in target) {
    const card = getCard(userId, target.cardId);
    return card && { boardId: card.boardId, cardId: card.id };
  }
  const found = getBoard(userId, target.boardId);
  return found && { boardId: found.id, cardId: null };
}

/** Saves a cleaned picture in place of any earlier one. */
export function saveImage(userId: string, target: ImageTarget, data: Buffer): { id: string } | "missing" | "full" {
  return db.transaction((tx) => {
    const spot = findTarget(userId, target);
    if (!spot) return "missing";
    tx.delete(image)
      .where(spot.cardId ? eq(image.cardId, spot.cardId) : and(eq(image.boardId, spot.boardId), isNull(image.cardId)))
      .run();
    const used = tx
      .select({ n: count() })
      .from(image)
      .innerJoin(board, eq(image.boardId, board.id))
      .where(eq(board.userId, userId))
      .get()!.n;
    // Only possible when adding, because replacing has just freed a place.
    if (used >= MAX_IMAGES) return "full";
    const id = randomUUID();
    tx.insert(image).values({ id, ...spot, data, createdAt: new Date() }).run();
    return { id };
  });
}

/** For the owner only. */
export function getImage(userId: string, id: string) {
  return db
    .select({ id: image.id, data: image.data })
    .from(image)
    .innerJoin(board, eq(image.boardId, board.id))
    .where(and(eq(image.id, id), eq(board.userId, userId)))
    .get();
}

/** For showing only: also finds pictures on boards shared with this person. */
export function getVisibleImage(userId: string, id: string) {
  return (
    getImage(userId, id) ??
    db
      .select({ id: image.id, data: image.data })
      .from(image)
      .innerJoin(boardViewer, eq(boardViewer.boardId, image.boardId))
      .where(and(eq(image.id, id), eq(boardViewer.userId, userId)))
      .get()
  );
}

export function deleteImage(userId: string, id: string) {
  if (!getImage(userId, id)) return false;
  return db.delete(image).where(eq(image.id, id)).run().changes > 0;
}
