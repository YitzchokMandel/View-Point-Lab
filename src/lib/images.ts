import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, eq, isNull } from "drizzle-orm";
import sharp from "sharp";
import { db } from "@/db";
import { board, image } from "@/db/schema";
import { can, openBoard } from "./board-access";
import { getCard, touch } from "./boards";
import { quote, record } from "./changes";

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

/** The board and card a picture is for, or undefined if this person may not change it. */
export function findTarget(userId: string, target: ImageTarget) {
  if ("cardId" in target) {
    const card = getCard(userId, target.cardId, "editCards");
    return card && { boardId: card.boardId, cardId: card.id, title: card.title };
  }
  return can(userId, target.boardId, "changeLook") ? { boardId: target.boardId, cardId: null } : undefined;
}

function tell(userId: string, spot: NonNullable<ReturnType<typeof findTarget>>, did: "changed" | "removed") {
  if (spot.cardId === null) record(userId, spot.boardId, `${did} the board's picture`);
  else touch(userId, { id: spot.cardId, boardId: spot.boardId }, `${did} the picture on ${quote(spot.title)}`);
}

/** Saves a cleaned picture in place of any earlier one. It counts towards the board owner's limit. */
export function saveImage(userId: string, target: ImageTarget, data: Buffer): { id: string } | "missing" | "full" {
  return db.transaction((tx) => {
    const spot = findTarget(userId, target);
    if (!spot) return "missing";
    const { boardId, cardId } = spot;
    const owner = tx.select({ id: board.userId }).from(board).where(eq(board.id, boardId)).get()!;
    tx.delete(image)
      .where(spot.cardId ? eq(image.cardId, spot.cardId) : and(eq(image.boardId, spot.boardId), isNull(image.cardId)))
      .run();
    const used = tx
      .select({ n: count() })
      .from(image)
      .innerJoin(board, eq(image.boardId, board.id))
      .where(eq(board.userId, owner.id))
      .get()!.n;
    // Only possible when adding, because replacing has just freed a place.
    if (used >= MAX_IMAGES) return "full";
    const id = randomUUID();
    tx.insert(image).values({ id, boardId, cardId, data, createdAt: new Date() }).run();
    tell(userId, spot, "changed");
    return { id };
  });
}

/** The picture, for anyone who may see its board. */
export function getVisibleImage(userId: string, id: string) {
  const found = db.select().from(image).where(eq(image.id, id)).get();
  return found && openBoard(userId, found.boardId) ? found : undefined;
}

export function deleteImage(userId: string, id: string) {
  const found = db.select({ boardId: image.boardId, cardId: image.cardId }).from(image).where(eq(image.id, id)).get();
  const spot = found && findTarget(userId, found.cardId ? { cardId: found.cardId } : { boardId: found.boardId });
  if (!spot) return false;
  db.delete(image).where(eq(image.id, id)).run();
  tell(userId, spot, "removed");
  return true;
}
