"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import {
  createBoard,
  createCard,
  createList,
  deleteBoard,
  deleteCard,
  deleteList,
  moveCard,
  renameBoard,
  renameList,
  updateCard,
} from "@/lib/boards";
import { getSession } from "@/lib/session";
import { boardSchema, cardEditSchema, cardMoveSchema, cardSchema, listSchema } from "@/lib/validation";

// Anyone can call these directly, so each one checks the login and its input.
// The owner always comes from the session, never from the browser.

type Result = { error: string } | { error?: undefined; id: string };

const LOGGED_OUT = { error: "Log in and try again." };
const BAD_NAME = { error: "Enter a board name of up to 80 characters." };
const NOT_FOUND = { error: "We can't find that board. It may have been deleted." };

export async function createBoardAction(data: unknown): Promise<Result> {
  const session = await getSession();
  if (!session) return LOGGED_OUT;
  const input = boardSchema.safeParse(data);
  if (!input.success) return BAD_NAME;
  return { id: createBoard(session.user.id, input.data.name).id };
}

export async function renameBoardAction(id: unknown, data: unknown): Promise<Result> {
  const session = await getSession();
  if (!session) return LOGGED_OUT;
  const boardId = z.string().safeParse(id);
  if (!boardId.success) return NOT_FOUND;
  const input = boardSchema.safeParse(data);
  if (!input.success) return BAD_NAME;
  if (!renameBoard(session.user.id, boardId.data, input.data.name)) return NOT_FOUND;
  refresh();
  return { id: boardId.data };
}

export async function deleteBoardAction(id: unknown): Promise<Result> {
  const session = await getSession();
  if (!session) return LOGGED_OUT;
  const boardId = z.string().safeParse(id);
  if (!boardId.success || !deleteBoard(session.user.id, boardId.data)) return NOT_FOUND;
  return { id: boardId.data };
}

// ---- Lists and cards ----

const GONE = { error: "We can't find that. It may have been deleted, so refresh the page." };

/** Shared steps: check the login, the ID and the input, make the change, then refresh the page. */
async function change<T>(
  id: unknown,
  schema: z.ZodType<T>,
  data: unknown,
  run: (userId: string, id: string, input: T) => boolean,
): Promise<Result> {
  const session = await getSession();
  if (!session) return LOGGED_OUT;
  const target = z.string().safeParse(id);
  if (!target.success) return GONE;
  const input = schema.safeParse(data);
  if (!input.success) return { error: input.error.issues[0].message };
  if (!run(session.user.id, target.data, input.data)) return GONE;
  refresh();
  return { id: target.data };
}

export async function createListAction(boardId: unknown, data: unknown) {
  return change(boardId, listSchema, data, (user, id, { name }) => !!createList(user, id, name));
}

export async function renameListAction(id: unknown, data: unknown) {
  return change(id, listSchema, data, (user, listId, { name }) => renameList(user, listId, name));
}

export async function deleteListAction(id: unknown) {
  return change(id, z.undefined(), undefined, deleteList);
}

export async function createCardAction(listId: unknown, data: unknown) {
  return change(listId, cardSchema, data, (user, id, { title }) => !!createCard(user, id, title));
}

export async function updateCardAction(id: unknown, data: unknown) {
  return change(id, cardEditSchema, data, updateCard);
}

export async function moveCardAction(id: unknown, data: unknown) {
  return change(id, cardMoveSchema, data, moveCard);
}

export async function deleteCardAction(id: unknown) {
  return change(id, z.undefined(), undefined, deleteCard);
}
