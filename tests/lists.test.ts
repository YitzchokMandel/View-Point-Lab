import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { db, runMigrations } from "@/db";
import { card, list, user } from "@/db/schema";

const login = vi.hoisted(() => ({ id: null as string | null }));
vi.mock("@/lib/session", () => ({ getSession: async () => (login.id ? { user: { id: login.id } } : null) }));
vi.mock("next/cache", () => ({ refresh: () => {} }));

import {
  createCardAction,
  createListAction,
  deleteCardAction,
  deleteListAction,
  moveCardAction,
  updateListAction,
  updateCardAction,
} from "@/app/(member)/boards/actions";
import { createBoard, createCard, createList, deleteBoard, getLists } from "@/lib/boards";

let boardId: string, todo: string, done: string, milk: string;

beforeAll(runMigrations);
beforeEach(() => {
  db.delete(user).run();
  const now = new Date();
  for (const id of ["ada", "bob"]) {
    db.insert(user)
      .values({ id, name: id, firstName: id, lastName: id, email: `${id}@example.com`, createdAt: now, updatedAt: now })
      .run();
  }
  boardId = createBoard("ada", { name: "Ada's board" }).id;
  todo = createList("ada", boardId, { name: "To do" })!;
  done = createList("ada", boardId, { name: "Done" })!;
  milk = createCard("ada", todo, "Milk")!;
  login.id = "ada";
});

const shape = () => getLists("ada", boardId).map((l) => [l.name, ...l.cards.map((c) => c.title)]);

it("adds lists and cards in order", async () => {
  expect((await createListAction(boardId, { name: " Later " })).error).toBeUndefined();
  expect((await createCardAction(todo, { title: " Eggs " })).error).toBeUndefined();
  expect(shape()).toEqual([["To do", "Milk", "Eggs"], ["Done"], ["Later"]]);
});

it("renames lists and cards without reordering them", async () => {
  await createCardAction(todo, { title: "Eggs" });
  await updateListAction(todo, { name: "Shopping" });
  await updateCardAction(milk, { title: "Oat milk", listId: todo });
  expect(shape()).toEqual([["Shopping", "Oat milk", "Eggs"], ["Done"]]);
});

it("moves a card to the end of another list", async () => {
  await createCardAction(done, { title: "Bread" });
  await updateCardAction(milk, { title: "Milk", listId: done });
  expect(shape()).toEqual([["To do"], ["Done", "Bread", "Milk"]]);
});

it("drops a card exactly where it was dragged", async () => {
  const eggs = createCard("ada", todo, "Eggs")!;
  const tea = createCard("ada", todo, "Tea")!;
  const move = async (id: string, listId: string, beforeId: string | null) =>
    expect((await moveCardAction(id, { listId, beforeId })).error).toBeUndefined();
  await move(tea, todo, milk);
  expect(shape()).toEqual([["To do", "Tea", "Milk", "Eggs"], ["Done"]]);
  await move(tea, todo, null);
  expect(shape()).toEqual([["To do", "Milk", "Eggs", "Tea"], ["Done"]]);
  await move(eggs, done, null);
  await move(milk, done, eggs);
  expect(shape()).toEqual([["To do", "Tea"], ["Done", "Milk", "Eggs"]]);
  await move(milk, done, milk);
  await move(tea, done, "deleted-card");
  await createCardAction(done, { title: "Last" });
  expect(shape()).toEqual([["To do"], ["Done", "Milk", "Eggs", "Tea", "Last"]]);
});

it("won't move a card to a different board, even your own", async () => {
  const elsewhere = createList("ada", createBoard("ada", { name: "Second" }).id, { name: "Elsewhere" })!;
  expect((await updateCardAction(milk, { title: "Milk", listId: elsewhere })).error).toBeTruthy();
  expect((await moveCardAction(milk, { listId: elsewhere, beforeId: null })).error).toBeTruthy();
  expect(shape()).toEqual([["To do", "Milk"], ["Done"]]);
});

it("deletes cards, lists and boards with what's inside them", async () => {
  await createCardAction(todo, { title: "Eggs" });
  await deleteCardAction(milk);
  expect(shape()).toEqual([["To do", "Eggs"], ["Done"]]);
  await deleteListAction(todo);
  expect(shape()).toEqual([["Done"]]);
  expect(db.select().from(card).all()).toHaveLength(0);
  deleteBoard("ada", boardId);
  expect(db.select().from(list).all()).toHaveLength(0);
});

it("keeps everyone else out, logged in or not", async () => {
  const bobsList = createList("bob", createBoard("bob", { name: "Bob's board" }).id, { name: "Bob's list" })!;
  const bobsCard = createCard("bob", bobsList, "Bob's card")!;
  for (const person of ["bob", null]) {
    login.id = person;
    const attempts = [
      createListAction(boardId, { name: "x" }),
      updateListAction(todo, { name: "x" }),
      deleteListAction(todo),
      createCardAction(todo, { title: "x" }),
      updateCardAction(milk, { title: "x", listId: todo }),
      updateCardAction(milk, { title: "x", listId: bobsList }),
      updateCardAction(bobsCard, { title: "x", listId: todo }),
      deleteCardAction(milk),
      moveCardAction(milk, { listId: done, beforeId: null }),
      moveCardAction(milk, { listId: bobsList, beforeId: null }),
      moveCardAction(bobsCard, { listId: todo, beforeId: milk }),
    ];
    for (const result of await Promise.all(attempts)) expect(result.error).toBeTruthy();
  }
  expect(getLists("bob", boardId)).toEqual([]);
  expect(shape()).toEqual([["To do", "Milk"], ["Done"]]);
});

it("refuses bad input", async () => {
  for (const bad of ["", " ", "x".repeat(201), undefined, 5]) {
    expect((await createListAction(boardId, { name: bad })).error).toBeTruthy();
    expect((await updateListAction(todo, { name: bad })).error).toBeTruthy();
    expect((await createCardAction(todo, { title: bad })).error).toBeTruthy();
    expect((await updateCardAction(milk, { title: bad, listId: todo })).error).toBeTruthy();
  }
  expect((await updateCardAction(milk, { title: "Milk" })).error).toBeTruthy();
  expect((await moveCardAction(milk, { listId: todo })).error).toBeTruthy();
  expect((await deleteCardAction({ id: milk })).error).toBeTruthy();
  expect(shape()).toEqual([["To do", "Milk"], ["Done"]]);
});

it("saves looks, and leaves them alone when they aren't mentioned", async () => {
  await updateCardAction(milk, { title: "Milk", listId: todo, sticker: "fire", color: "sky" });
  await updateListAction(todo, { name: "To do", icon: "star" });
  await moveCardAction(milk, { listId: done, beforeId: null });
  await updateCardAction(milk, { title: "Oat milk", listId: todo });
  expect(getLists("ada", boardId)[0]).toMatchObject({ icon: "star", cards: [{ title: "Oat milk", sticker: "fire", color: "sky" }] });
  expect((await updateCardAction(milk, { title: "Milk", listId: todo, color: "plaid" })).error).toBeTruthy();
  await updateCardAction(milk, { title: "Milk", listId: todo, sticker: "", color: "" });
  expect(getLists("ada", boardId)[0].cards[0]).toMatchObject({ sticker: null, color: null });
});
