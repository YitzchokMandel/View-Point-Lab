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
  addComment,
  addItem,
  createLabel,
  deleteComment,
  deleteItem,
  deleteLabel,
  moveItem,
  setCardLabel,
  setCardMember,
  updateItem,
  updateLabel,
} from "@/lib/card-details";
import { change, LOGGED_OUT, type Result } from "@/lib/change";
import { getSession } from "@/lib/session";
import {
  boardSchema,
  cardEditSchema,
  cardLabelSchema,
  cardMemberSchema,
  cardMoveSchema,
  cardSchema,
  commentSchema,
  itemEditSchema,
  itemMoveSchema,
  itemSchema,
  labelSchema,
  listSchema,
} from "@/lib/validation";

// Anyone can call these directly, so each one checks the login and its input.
// The owner always comes from the session, never from the browser.

const NOT_FOUND = { error: "We can't find that board, or you can't change it any more. Refresh the page." };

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

// ---- Assigned people and comments ----

export async function setCardMemberAction(cardId: unknown, data: unknown) {
  return change(cardId, cardMemberSchema, data, setCardMember);
}

export async function addCommentAction(cardId: unknown, data: unknown) {
  return change(cardId, commentSchema, data, addComment);
}

export async function deleteCommentAction(id: unknown) {
  return change(id, z.undefined(), undefined, deleteComment);
}
