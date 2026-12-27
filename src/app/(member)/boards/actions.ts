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
  updateBoard,
  updateList,
  updateCard,
} from "@/lib/boards";
import {
  addItem,
  createLabel,
  deleteItem,
  deleteLabel,
  moveItem,
  setCardLabel,
  updateItem,
  updateLabel,
} from "@/lib/card-details";
import { getSession } from "@/lib/session";
import {
  boardSchema,
  cardEditSchema,
  cardLabelSchema,
  cardMoveSchema,
  cardSchema,
  itemEditSchema,
  itemMoveSchema,
  itemSchema,
  labelSchema,
  listSchema,
} from "@/lib/validation";

// Anyone can call these directly, so each one checks the login and its input.
// The owner always comes from the session, never from the browser.

type Result = { error: string } | { error?: undefined; id: string };

const LOGGED_OUT = { error: "Log in and try again." };
const NOT_FOUND = { error: "We can't find that board. It may have been deleted." };

export async function createBoardAction(data: unknown): Promise<Result> {
  const session = await getSession();
  if (!session) return LOGGED_OUT;
  const input = boardSchema.safeParse(data);
  if (!input.success) return { error: input.error.issues[0].message };
  return { id: createBoard(session.user.id, input.data).id };
}

export async function updateBoardAction(id: unknown, data: unknown): Promise<Result> {
  const session = await getSession();
  if (!session) return LOGGED_OUT;
  const boardId = z.string().safeParse(id);
  if (!boardId.success) return NOT_FOUND;
  const input = boardSchema.safeParse(data);
  if (!input.success) return { error: input.error.issues[0].message };
  if (!updateBoard(session.user.id, boardId.data, input.data)) return NOT_FOUND;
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
  run: (userId: string, id: string, input: T) => boolean | { error: string },
): Promise<Result> {
  const session = await getSession();
  if (!session) return LOGGED_OUT;
  const target = z.string().safeParse(id);
  if (!target.success) return GONE;
  const input = schema.safeParse(data);
  if (!input.success) return { error: input.error.issues[0].message };
  const done = run(session.user.id, target.data, input.data);
  if (!done) return GONE;
  if (done !== true) return done;
  refresh();
  return { id: target.data };
}

export async function createListAction(boardId: unknown, data: unknown) {
  return change(boardId, listSchema, data, (user, id, input) => !!createList(user, id, input));
}

export async function updateListAction(id: unknown, data: unknown) {
  return change(id, listSchema, data, updateList);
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

// ---- Labels and checklists ----

export async function createLabelAction(boardId: unknown, data: unknown) {
  return change(boardId, labelSchema, data, createLabel);
}

export async function updateLabelAction(id: unknown, data: unknown) {
  return change(id, labelSchema, data, updateLabel);
}

export async function deleteLabelAction(id: unknown) {
  return change(id, z.undefined(), undefined, deleteLabel);
}

export async function setCardLabelAction(cardId: unknown, data: unknown) {
  return change(cardId, cardLabelSchema, data, setCardLabel);
}

export async function addItemAction(cardId: unknown, data: unknown) {
  return change(cardId, itemSchema, data, addItem);
}

export async function updateItemAction(id: unknown, data: unknown) {
  return change(id, itemEditSchema, data, updateItem);
}

export async function moveItemAction(id: unknown, data: unknown) {
  return change(id, itemMoveSchema, data, moveItem);
}

export async function deleteItemAction(id: unknown) {
  return change(id, z.undefined(), undefined, deleteItem);
}
