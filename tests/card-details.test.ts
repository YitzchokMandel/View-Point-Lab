import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { db, runMigrations } from "@/db";
import { boardViewer, cardLabel, cardMember, checklistItem, comment, label, user } from "@/db/schema";

const login = vi.hoisted(() => ({ id: null as string | null }));
vi.mock("@/lib/session", () => ({ getSession: async () => (login.id ? { user: { id: login.id } } : null) }));
vi.mock("next/cache", () => ({ refresh: () => {} }));

import { saveDueSettingAction } from "@/app/(member)/account/actions";
import {
  addCommentAction, addItemAction, createLabelAction, deleteCommentAction, deleteItemAction, deleteLabelAction, moveCardAction, moveItemAction, setCardLabelAction,
  setCardMemberAction, updateCardAction, updateItemAction, updateLabelAction,
} from "@/app/(member)/boards/actions";
import { createBoard, createCard, createList, deleteBoard, deleteCard, getLists } from "@/lib/boards";
import { getDueCards, getLabels, MAX_COMMENTS, MAX_ITEMS, MAX_LABELS } from "@/lib/card-details";
import { showsDueTimes } from "@/lib/settings";
import { removePerson } from "@/lib/sharing";
import { COMMENT_MAX } from "@/lib/validation";

let boardId: string, listId: string, cardId: string;

beforeAll(runMigrations);
beforeEach(() => {
  db.delete(user).run();
  const now = new Date();
  for (const id of ["ada", "bob"]) {
    db.insert(user)
      .values({ id, name: id, firstName: id, lastName: id, email: `${id}@example.com`, createdAt: now, updatedAt: now })
      .run();
  }
  boardId = createBoard("ada", { name: "Trip" }).id;
  listId = createList("ada", boardId, { name: "To do" })!;
  cardId = createCard("ada", listId, "Pack")!;
  login.id = "ada";
});

const theCard = () => getLists("ada", boardId).flatMap((l) => l.cards).find((c) => c.id === cardId)!;
const items = () => theCard().checklist.map((i) => (i.done ? `[${i.text}]` : i.text));
const itemId = (text: string) => theCard().checklist.find((i) => i.text === text)!.id;
async function ok(result: Promise<{ error?: string }>) {
  expect((await result).error).toBeUndefined();
}
async function newLabel(name = "Urgent", color = "coral") {
  await ok(createLabelAction(boardId, { name, color }));
  return getLabels("ada", boardId).find((l) => l.name === name)!.id;
}

it("saves the description and due date, and drops a time that has no date", async () => {
  const base = { title: "Pack", listId };
  await ok(updateCardAction(cardId, { ...base, description: "Shoes\nHat", dueDate: "2027-01-05", dueTime: "15:00" }));
  expect(theCard()).toMatchObject({ description: "Shoes\nHat", dueDate: "2027-01-05", dueTime: "15:00" });
  // With the "date only" setting, no time is sent, and the saved one is kept.
  await ok(updateCardAction(cardId, { ...base, dueDate: "2027-01-06" }));
  expect(theCard()).toMatchObject({ description: "Shoes\nHat", dueDate: "2027-01-06", dueTime: "15:00" });
  await ok(updateCardAction(cardId, { ...base, description: "", dueDate: "" }));
  expect(theCard()).toMatchObject({ description: null, dueDate: null, dueTime: null });
});

it("puts labels on cards, changes them and deletes them", async () => {
  const urgent = await newLabel();
  const fun = await newLabel("Fun", "violet");
  await ok(setCardLabelAction(cardId, { labelId: urgent, on: true }));
  await ok(setCardLabelAction(cardId, { labelId: urgent, on: true })); // Twice does no harm.
  await ok(setCardLabelAction(cardId, { labelId: fun, on: true }));
  expect(theCard().labelIds.sort()).toEqual([urgent, fun].sort());
  await ok(updateLabelAction(urgent, { name: "Now", color: "pink" }));
  expect(getLabels("ada", boardId)).toMatchObject([{ name: "Fun" }, { name: "Now", color: "pink" }]);
  await ok(setCardLabelAction(cardId, { labelId: fun, on: false }));
  await ok(deleteLabelAction(urgent));
  expect(theCard().labelIds).toEqual([]);
});

it("refuses a label from another board, even your own", async () => {
  const other = createBoard("ada", { name: "Other" }).id;
  await ok(createLabelAction(other, { name: "Elsewhere", color: "sky" }));
  const labelId = getLabels("ada", other)[0].id;
  expect((await setCardLabelAction(cardId, { labelId, on: true })).error).toBeTruthy();
  expect(theCard().labelIds).toEqual([]);
});

it("adds, ticks, edits, reorders and deletes checklist items", async () => {
  for (const text of ["One", "Two", "Three"]) await ok(addItemAction(cardId, { text }));
  await ok(updateItemAction(itemId("Two"), { done: true }));
  await ok(moveItemAction(itemId("Three"), { by: -1 }));
  expect(items()).toEqual(["One", "Three", "[Two]"]);
  await ok(moveItemAction(itemId("One"), { by: -1 })); // Already first.
  await ok(moveItemAction(itemId("One"), { by: 1 }));
  await ok(updateItemAction(itemId("Two"), { text: "Second" }));
  expect(items()).toEqual(["Three", "One", "[Second]"]);
  await ok(deleteItemAction(itemId("One")));
  await ok(addItemAction(cardId, { text: "Last" }));
  expect(items()).toEqual(["Three", "[Second]", "Last"]);
});

const share = (role: "viewer" | "editor") =>
  db.insert(boardViewer).values({ boardId, userId: "bob", role, createdAt: new Date() }).run();
const texts = () => theCard().comments.map((c) => c.text);
const commentId = (text: string) => theCard().comments.find((c) => c.text === text)!.id;

it("assigns people on the board, and only them", async () => {
  expect((await setCardMemberAction(cardId, { memberId: "bob", on: true })).error).toBeTruthy(); // Not shared yet.
  share("viewer");
  for (const memberId of ["bob", "ada", "bob"]) await ok(setCardMemberAction(cardId, { memberId, on: true })); // Twice does no harm.
  expect(theCard().memberIds).toEqual(["ada", "bob"]);
  await ok(setCardMemberAction(cardId, { memberId: "ada", on: false }));
  expect(theCard().memberIds).toEqual(["bob"]);
  removePerson("ada", "bob");
  expect(theCard().memberIds).toEqual([]);
});

it("adds comments in order, and lets authors delete only their own", async () => {
  share("editor");
  await ok(addCommentAction(cardId, { text: " Blue?\r\nOr green? " }));
  login.id = "bob";
  for (const text of ["Blue", "Oops", "Thanks"]) await ok(addCommentAction(cardId, { text }));
  expect(texts()).toEqual(["Blue?\nOr green?", "Blue", "Oops", "Thanks"]);
  expect(theCard().comments[1]).toMatchObject({ userId: "bob", author: "bob" });
  await ok(deleteCommentAction(commentId("Oops")));
  expect((await deleteCommentAction(theCard().comments[0].id)).error).toBeTruthy();
  db.update(boardViewer).set({ role: "viewer" }).run();
  expect((await deleteCommentAction(commentId("Blue"))).error).toBeTruthy(); // Can only look now.
  login.id = "ada";
  await ok(deleteCommentAction(commentId("Thanks"))); // The owner can delete anyone's.
  removePerson("ada", "bob");
  expect(texts()).toEqual(["Blue?\nOr green?", "Blue"]);
  db.delete(user).where(eq(user.id, "bob")).run();
  expect(theCard().comments[1]).toMatchObject({ text: "Blue", userId: null, author: null });
});

it("refuses empty, long and too many comments", async () => {
  for (const text of [" \n ", "x".repeat(COMMENT_MAX + 1), undefined]) expect((await addCommentAction(cardId, { text })).error).toBeTruthy();
  await ok(addCommentAction(cardId, { text: "x".repeat(COMMENT_MAX) }));
  for (let i = 1; i < MAX_COMMENTS; i++) await ok(addCommentAction(cardId, { text: `${i}` }));
  expect((await addCommentAction(cardId, { text: "Too many" })).error).toContain(String(MAX_COMMENTS));
});

it("keeps details when a card moves", async () => {
  const done = createList("ada", boardId, { name: "Done" })!;
  await ok(setCardLabelAction(cardId, { labelId: await newLabel(), on: true }));
  await ok(addItemAction(cardId, { text: "One" }));
  await ok(moveCardAction(cardId, { listId: done, beforeId: null }));
  expect(theCard()).toMatchObject({ listId: done, labelIds: [expect.any(String)], checklist: [{ text: "One" }] });
});

it("keeps everyone else out, logged in or not", async () => {
  const labelId = await newLabel();
  await ok(addItemAction(cardId, { text: "One" }));
  const item = itemId("One");
  const before = JSON.stringify([getLists("ada", boardId), getLabels("ada", boardId)]);
  for (const person of ["bob", null]) {
    login.id = person;
    const attempts = [
      createLabelAction(boardId, { name: "x", color: "sky" }),
      updateLabelAction(labelId, { name: "x", color: "sky" }),
      deleteLabelAction(labelId),
      setCardLabelAction(cardId, { labelId, on: true }),
      addItemAction(cardId, { text: "x" }),
      updateItemAction(item, { done: true }),
      updateItemAction(item, { text: "x" }),
      moveItemAction(item, { by: 1 }),
      deleteItemAction(item),
      updateCardAction(cardId, { title: "x", listId, description: "x" }),
    ];
    for (const result of await Promise.all(attempts)) expect(result.error).toBeTruthy();
  }
  expect(getLabels("bob", boardId)).toEqual([]);
  expect((await saveDueSettingAction({ dueDates: "time" })).error).toBeTruthy(); // Still logged out.
  expect(JSON.stringify([getLists("ada", boardId), getLabels("ada", boardId)])).toBe(before);
});

it("refuses bad input and keeps to the limits", async () => {
  const labelId = await newLabel();
  await ok(addItemAction(cardId, { text: "One" }));
  const bad = [
    createLabelAction(boardId, { name: " ", color: "sky" }),
    createLabelAction(boardId, { name: "x", color: "plaid" }),
    createLabelAction(boardId, { name: "x".repeat(31), color: "sky" }),
    setCardLabelAction(cardId, { labelId }),
    addItemAction(cardId, { text: "x".repeat(201) }),
    updateItemAction(itemId("One"), {}),
    moveItemAction(itemId("One"), { by: 5 }),
    updateCardAction(cardId, { title: "Pack", listId, dueDate: "2027-02-30" }),
  ];
  for (const result of await Promise.all(bad)) expect(result.error).toBeTruthy();
  for (let i = 1; i < MAX_LABELS; i++) await newLabel(`Label ${i}`);
  expect((await createLabelAction(boardId, { name: "Too many", color: "sky" })).error).toContain(String(MAX_LABELS));
  for (let i = 1; i < MAX_ITEMS; i++) await ok(addItemAction(cardId, { text: `Item ${i}` }));
  expect((await addItemAction(cardId, { text: "Too many" })).error).toContain(String(MAX_ITEMS));
});

it("cleans up with the card and the board", async () => {
  await ok(setCardLabelAction(cardId, { labelId: await newLabel(), on: true }));
  await ok(addItemAction(cardId, { text: "One" }));
  await ok(setCardMemberAction(cardId, { memberId: "ada", on: true }));
  await ok(addCommentAction(cardId, { text: "Hi" }));
  deleteCard("ada", cardId);
  expect([db.select().from(cardMember).all().length, db.select().from(comment).all().length]).toEqual([0, 0]);
  expect([db.select().from(cardLabel).all().length, db.select().from(checklistItem).all().length]).toEqual([0, 0]);
  expect(db.select().from(label).all()).toHaveLength(1);
  deleteBoard("ada", boardId);
  expect(db.select().from(label).all()).toHaveLength(0);
});

it("lists due cards from your own boards, earliest first, without finished ones", async () => {
  const add = async (title: string, list: string, dueDate: string) =>
    ok(updateCardAction(createCard(login.id!, list, title), { title, listId: list, dueDate }));
  const second = createList("ada", createBoard("ada", { name: "Home" }).id, { name: "Soon" })!;
  await add("Later", listId, "2027-03-01");
  await add("Sooner", second, "2027-01-02");
  await add("Finished", createList("ada", boardId, { name: "DONE" })!, "2027-01-01");
  login.id = "bob";
  await add("Bob's", createList("bob", createBoard("bob", { name: "Bob" }).id, { name: "To do" })!, "2027-01-01");
  expect(getDueCards("ada").map((c) => [c.title, c.boardName])).toEqual([["Sooner", "Home"], ["Later", "Trip"]]);
});

it("saves the due date setting for one person only", async () => {
  expect(showsDueTimes("ada")).toBe(false);
  await ok(saveDueSettingAction({ dueDates: "time" }));
  expect([showsDueTimes("ada"), showsDueTimes("bob")]).toEqual([true, false]);
  expect((await saveDueSettingAction({ dueDates: "always" })).error).toBeTruthy();
  await ok(saveDueSettingAction({ dueDates: "date" }));
  expect(showsDueTimes("ada")).toBe(false);
});
