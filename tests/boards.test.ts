import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { db, runMigrations } from "@/db";
import { board, user } from "@/db/schema";

const login = vi.hoisted(() => ({ id: null as string | null }));
vi.mock("@/lib/session", () => ({ getSession: async () => (login.id ? { user: { id: login.id } } : null) }));
vi.mock("next/cache", () => ({ refresh: () => {} }));

import { createBoardAction, deleteBoardAction, renameBoardAction } from "@/app/(member)/boards/actions";
import { getBoard, listBoards } from "@/lib/boards";

beforeAll(runMigrations);
beforeEach(() => {
  db.delete(user).run();
  const now = new Date();
  for (const id of ["ada", "bob"]) {
    db.insert(user)
      .values({ id, name: id, firstName: id, lastName: id, email: `${id}@example.com`, createdAt: now, updatedAt: now })
      .run();
  }
  login.id = "ada";
});

async function create(name: string) {
  const result = await createBoardAction({ name });
  if (result.error !== undefined) throw new Error(result.error);
  return result.id;
}

it("gives each person their own boards", async () => {
  const adas = await create("  Ada's plans ");
  login.id = "bob";
  const bobs = await create("Bob's plans");
  expect(listBoards("ada")).toMatchObject([{ id: adas, name: "Ada's plans" }]);
  expect(listBoards("bob")).toMatchObject([{ id: bobs, name: "Bob's plans" }]);
});

it("stops people opening, renaming or deleting someone else's board", async () => {
  const id = await create("Private");
  login.id = "bob";
  expect(getBoard("bob", id)).toBeUndefined();
  const missing = await renameBoardAction("no-such-board", { name: "Mine now" });
  expect(missing.error).toBeTruthy();
  expect(await renameBoardAction(id, { name: "Mine now" })).toEqual(missing);
  expect(await deleteBoardAction(id)).toEqual(missing);
  expect(getBoard("ada", id)).toMatchObject({ name: "Private", userId: "ada" });
});

it("ignores an owner sent by the browser", async () => {
  await createBoardAction({ name: "Sneaky", userId: "bob" });
  expect(listBoards("bob")).toHaveLength(0);
  expect(listBoards("ada")).toHaveLength(1);
});

it("lets the owner rename and delete", async () => {
  const id = await create("Old");
  expect(await renameBoardAction(id, { name: "New" })).toEqual({ id });
  expect(getBoard("ada", id)!.name).toBe("New");
  expect(await deleteBoardAction(id)).toEqual({ id });
  expect(listBoards("ada")).toHaveLength(0);
});

it("refuses logged-out people and bad input", async () => {
  const id = await create("Safe");
  for (const bad of [{ name: " " }, { name: "x".repeat(81) }, {}, null]) {
    expect((await createBoardAction(bad)).error).toBeTruthy();
    expect((await renameBoardAction(id, bad)).error).toBeTruthy();
  }
  expect((await deleteBoardAction({ id })).error).toBeTruthy();
  login.id = null;
  expect((await createBoardAction({ name: "Nope" })).error).toBeTruthy();
  expect((await renameBoardAction(id, { name: "Nope" })).error).toBeTruthy();
  expect((await deleteBoardAction(id)).error).toBeTruthy();
  expect(db.select().from(board).all()).toMatchObject([{ name: "Safe" }]);
});

it("removes a person's boards with their account", async () => {
  await create("Gone");
  db.delete(user).run();
  expect(db.select().from(board).all()).toHaveLength(0);
});
