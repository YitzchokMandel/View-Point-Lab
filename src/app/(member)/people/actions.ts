"use server";

import { z } from "zod";
import { change } from "@/lib/change";
import {
  addPerson,
  approveRequest,
  askForAccess,
  blockPerson,
  declineRequest,
  dropRequest,
  leaveBoard,
  removeFromBoard,
  removePerson,
  setBoards,
  unblockPerson,
} from "@/lib/sharing";
import { addPersonSchema, askSchema, boardIdsSchema } from "@/lib/validation";

// As with boards, "who is doing this" always comes from the login, never from the browser.

const nothing = z.undefined();

export async function addPersonAction(data: unknown) {
  return change("", addPersonSchema, data, (user, _, input) => addPerson(user, input));
}

export async function askForAccessAction(data: unknown) {
  return change("", askSchema, data, (user, _, input) => askForAccess(user, input));
}

export async function approveAction(personId: unknown, data: unknown) {
  return change(personId, boardIdsSchema, data, approveRequest);
}

export async function declineAction(personId: unknown) {
  return change(personId, nothing, undefined, declineRequest);
}

export async function dropRequestAction(personId: unknown) {
  return change(personId, nothing, undefined, dropRequest);
}

export async function setBoardsAction(personId: unknown, data: unknown) {
  return change(personId, boardIdsSchema, data, setBoards);
}

export async function removePersonAction(personId: unknown) {
  return change(personId, nothing, undefined, removePerson);
}

export async function removeFromBoardAction(personId: unknown, data: unknown) {
  return change(personId, z.object({ boardId: z.string() }), data, removeFromBoard);
}

export async function leaveBoardAction(boardId: unknown) {
  return change(boardId, nothing, undefined, leaveBoard);
}

export async function blockAction(personId: unknown) {
  return change(personId, nothing, undefined, blockPerson);
}

export async function unblockAction(personId: unknown) {
  return change(personId, nothing, undefined, unblockPerson);
}
