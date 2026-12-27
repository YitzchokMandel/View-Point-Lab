"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createBoard, deleteBoard, renameBoard } from "@/lib/boards";
import { getSession } from "@/lib/session";
import { boardSchema } from "@/lib/validation";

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
