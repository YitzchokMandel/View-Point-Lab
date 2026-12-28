import sharp from "sharp";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { db, runMigrations } from "@/db";
import { accessRequest, block, board, boardViewer, rateLimit, user } from "@/db/schema";

const login = vi.hoisted(() => ({ id: null as string | null }));
const session = async () => (login.id ? { user: { id: login.id } } : null);
vi.mock("@/lib/session", () => ({ getSession: () => session() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: () => session() } } }));
vi.mock("next/cache", () => ({ refresh: () => {} }));

import * as boardActions from "@/app/(member)/boards/actions";
import {
  addPersonAction, approveAction, askForAccessAction, blockAction, declineAction, dropRequestAction, leaveBoardAction,
  removeFromBoardAction, removePersonAction, setBoardsAction, unblockAction,
} from "@/app/(member)/people/actions";
import { DELETE, GET } from "@/app/api/images/[id]/route";
import { POST } from "@/app/api/images/route";
import { openBoard } from "@/lib/board-access";
import { createBoard, createCard, createList, deleteBoard, getBoard, getLists, listBoards } from "@/lib/boards";
import { getDueCards, getLabels } from "@/lib/card-details";
import { saveImage } from "@/lib/images";
import {
  countWaiting, listBlocked, listMyRequests, listSharedBoards, listViewers, listWaiting, MAX_LOOKUPS,
} from "@/lib/sharing";

const ORIGIN = "http://localhost:3000";
let trip: string, secret: string, listId: string, cardId: string, imageId: string, photo: Buffer;

beforeAll(async () => {
  runMigrations();
  photo = await sharp({ create: { width: 9, height: 9, channels: 3, background: "#fff" } }).webp().toBuffer();
});
beforeEach(() => {
  db.delete(user).run();
  db.delete(rateLimit).run();
  const now = new Date();
  for (const id of ["ada", "bob", "eve"]) {
    db.insert(user)
      .values({
        id, name: `${id} Test`, firstName: id, lastName: "Test", email: `${id}@private.example`, phone: "555-0100-999",
        username: id, displayUsername: id.toUpperCase(), createdAt: now, updatedAt: now,
      })
      .run();
  }
  trip = createBoard("ada", { name: "Trip" }).id;
  secret = createBoard("ada", { name: "Secret" }).id;
  listId = createList("ada", trip, { name: "To do" })!;
  cardId = createCard("ada", listId, "Pack")!;
  imageId = (saveImage("ada", { cardId }, photo) as { id: string }).id;
  login.id = "ada";
});

const seats = (...ids: string[]) => ids.map((boardId) => ({ boardId, role: "viewer" }));
const as = <T>(who: string | null, run: () => T) => {
  login.id = who;
  return run();
};
async function ok(result: Promise<{ error?: string }>) {
  expect((await result).error).toBeUndefined();
}
async function refused(result: Promise<{ error?: string }>) {
  const { error } = await result;
  expect(error).toBeTruthy();
  return error!;
}
const at = { params: Promise.resolve({ id: "" }) };
const view = (who: string | null, id = imageId, headers = {}) =>
  as(who, () => GET(new Request(`${ORIGIN}/api/images/${id}`, { headers }), { ...at, params: Promise.resolve({ id }) }));
const share = (boardIds = [trip], username = "bob") => as("ada", () => addPersonAction({ username, boards: seats(...boardIds) }));
const ask = (who = "bob", username = "ada", message = "") => as(who, () => askForAccessAction({ username, message }));

it("shows an added person only the boards that were picked", async () => {
  await ok(share([trip], "@BOB"));
  expect(openBoard("bob", trip)).toMatchObject({ role: "viewer", board: { name: "Trip" }, owner: { name: "ada Test", username: "ADA" } });
  expect(openBoard("bob", secret)).toBeUndefined();
  expect(openBoard("eve", trip)).toBeUndefined();
  expect(openBoard("ada", trip)).toMatchObject({ role: "owner" });
  expect(listSharedBoards("bob").map((b) => b.name)).toEqual(["Trip"]);
  expect(listBoards("bob")).toEqual([]);
  expect(getDueCards("bob")).toEqual([]);
  expect((await view("bob")).status).toBe(200);
  expect((await view("eve")).status).toBe(404);
  expect((await view(null)).status).toBe(404);
});

it("refuses every change from a viewer", async () => {
  await ok(boardActions.createLabelAction(trip, { name: "Urgent", color: "coral" }));
  await ok(boardActions.addItemAction(cardId, { text: "Socks" }));
  await ok(boardActions.addCommentAction(cardId, { text: "Hi" }));
  await ok(share());
  const labelId = getLabels("ada", trip)[0].id;
  const itemId = getLists("ada", trip)[0].cards[0].checklist[0].id;
  const commentId = getLists("ada", trip)[0].cards[0].comments[0].id;
  const before = JSON.stringify([getBoard("ada", trip), getLists("ada", trip), getLabels("ada", trip), listViewers("ada")]);
  login.id = "bob";
  const attempts: Record<string, () => Promise<{ error?: string }>> = {
    updateBoardAction: () => boardActions.updateBoardAction(trip, { name: "x" }),
    deleteBoardAction: () => boardActions.deleteBoardAction(trip),
    createListAction: () => boardActions.createListAction(trip, { name: "x" }),
    updateListAction: () => boardActions.updateListAction(listId, { name: "x" }),
    deleteListAction: () => boardActions.deleteListAction(listId),
    createCardAction: () => boardActions.createCardAction(listId, { title: "x" }),
    updateCardAction: () => boardActions.updateCardAction(cardId, { title: "x", listId }),
    moveCardAction: () => boardActions.moveCardAction(cardId, { listId, beforeId: null }),
    deleteCardAction: () => boardActions.deleteCardAction(cardId),
    createLabelAction: () => boardActions.createLabelAction(trip, { name: "x", color: "sky" }),
    updateLabelAction: () => boardActions.updateLabelAction(labelId, { name: "x", color: "sky" }),
    deleteLabelAction: () => boardActions.deleteLabelAction(labelId),
    setCardLabelAction: () => boardActions.setCardLabelAction(cardId, { labelId, on: true }),
    addItemAction: () => boardActions.addItemAction(cardId, { text: "x" }),
    updateItemAction: () => boardActions.updateItemAction(itemId, { done: true }),
    moveItemAction: () => boardActions.moveItemAction(itemId, { by: 1 }),
    deleteItemAction: () => boardActions.deleteItemAction(itemId),
    setCardMemberAction: () => boardActions.setCardMemberAction(cardId, { memberId: "bob", on: true }),
    addCommentAction: () => boardActions.addCommentAction(cardId, { text: "x" }),
    deleteCommentAction: () => boardActions.deleteCommentAction(commentId),
  };
  // A new board action must be added here too. Creating your own board is the one thing anyone may do.
  expect(Object.keys(attempts).sort()).toEqual(Object.keys(boardActions).filter((n) => n !== "createBoardAction").sort());
  for (const attempt of Object.values(attempts)) await refused(attempt());
  await refused(addPersonAction({ username: "eve", boards: seats(trip) }));
  await refused(setBoardsAction("bob", { boards: seats(trip, secret) }));
  await refused(removePersonAction("bob"));

  const headers = { origin: ORIGIN };
  for (const target of [`board=${trip}`, `card=${cardId}`]) {
    const upload = new Request(`${ORIGIN}/api/images?${target}`, { method: "POST", headers, body: new Uint8Array(photo) });
    expect((await POST(upload)).status).toBe(404);
  }
  const removal = new Request(`${ORIGIN}/api/images/${imageId}`, { method: "DELETE", headers });
  expect((await DELETE(removal, { params: Promise.resolve({ id: imageId }) })).status).toBe(404);
  expect(JSON.stringify([getBoard("ada", trip), getLists("ada", trip), getLabels("ada", trip), listViewers("ada")])).toBe(before);
});

it("ends access at once when removed, unticked or left", async () => {
  await ok(share([trip, secret]));
  const seen = await view("bob");
  const etag = seen.headers.get("etag")!;
  expect(seen.headers.get("cache-control")).toBe("private, no-cache");
  expect((await view("bob", imageId, { "if-none-match": etag })).status).toBe(304);
  await ok(as("ada", () => setBoardsAction("bob", { boards: seats(secret) })));
  expect(listSharedBoards("bob").map((b) => b.name)).toEqual(["Secret"]);
  expect((await view("bob", imageId, { "if-none-match": etag })).status).toBe(404);
  await ok(as("bob", () => leaveBoardAction(secret)));
  expect(openBoard("bob", secret)).toBeUndefined();
  await ok(share([trip, secret]));
  await ok(as("ada", () => removeFromBoardAction("bob", { boardId: trip })));
  expect(openBoard("bob", trip)).toBeUndefined();
  await ok(as("ada", () => removePersonAction("bob")));
  expect(listViewers("ada")).toEqual([]);
});

it("asks, and gives nothing until the right person approves", async () => {
  await ok(ask("bob", "ada", " Hi, it's Bob "));
  expect(await refused(ask())).toContain("already asked");
  expect(listWaiting("ada")).toEqual([{ id: "bob", name: "bob Test", username: "BOB", message: "Hi, it's Bob", role: "viewer" }]);
  expect([countWaiting("ada"), countWaiting("bob")]).toEqual([1, 0]);
  expect(listSharedBoards("bob")).toEqual([]);
  await refused(as("bob", () => approveAction("bob", { boards: seats(trip) })));
  await refused(as("eve", () => approveAction("bob", { boards: seats(trip) })));
  await refused(as("eve", () => declineAction("bob")));
  await refused(as("ada", () => approveAction("eve", { boards: seats(trip) }))); // Never asked.
  await refused(as("ada", () => approveAction("bob", { boards: seats() })));
  await ok(as("ada", () => approveAction("bob", { boards: seats(trip) })));
  expect(listSharedBoards("bob").map((b) => b.name)).toEqual(["Trip"]);
  expect([countWaiting("ada"), listMyRequests("bob").length]).toEqual([0, 0]);
});

it("lets a declined person ask again, and anyone cancel their own request", async () => {
  await ok(ask());
  await ok(as("ada", () => declineAction("bob")));
  expect(listMyRequests("bob")).toMatchObject([{ id: "ada", status: "declined" }]);
  expect(countWaiting("ada")).toBe(0);
  await refused(as("ada", () => approveAction("bob", { boards: seats(trip) })));
  await ok(ask("bob", "ada", "Please"));
  expect(listWaiting("ada")).toMatchObject([{ message: "Please" }]);
  await ok(as("bob", () => dropRequestAction("ada")));
  expect(countWaiting("ada")).toBe(0);
});

it("blocks in both directions, and unblocking brings nothing back", async () => {
  const bobs = createBoard("bob", { name: "Bob's" }).id;
  await ok(share([trip]));
  await ok(as("bob", () => addPersonAction({ username: "ada", boards: seats(bobs) })));
  await ok(ask("bob"));
  await ok(as("ada", () => blockAction("bob")));
  expect([openBoard("bob", trip), openBoard("ada", bobs), countWaiting("ada")]).toEqual([undefined, undefined, 0]);
  expect(await refused(ask("bob"))).toBe("You can't ask this person right now.");
  await refused(as("bob", () => addPersonAction({ username: "ada", boards: seats(bobs) })));
  await refused(share([trip]));
  await refused(as("bob", () => unblockAction("ada"))); // Only the person who blocked can undo it.
  expect([listBlocked("ada").map((p) => p.id), listBlocked("bob")]).toEqual([["bob"], []]);
  await ok(as("ada", () => unblockAction("bob")));
  expect(openBoard("bob", trip)).toBeUndefined();
  await ok(ask("bob"));
});

it("lets a viewer block an owner, but nobody block a stranger by ID", async () => {
  await ok(share([trip]));
  await refused(as("eve", () => blockAction("ada")));
  await refused(as("eve", () => blockAction("nobody")));
  await ok(as("bob", () => blockAction("ada")));
  expect(listViewers("ada")).toEqual([]);
  await refused(share([trip]));
});

it("shares only boards you own, with people you may add", async () => {
  const bobs = createBoard("bob", { name: "Bob's" }).id;
  await refused(share([trip, bobs]));
  await refused(share(["made-up"]));
  await refused(share([]));
  await refused(as("ada", () => setBoardsAction("eve", { boards: seats(trip) }))); // Not a viewer yet.
  expect(await refused(share([trip], "ada"))).toContain("your own");
  expect(await refused(share([trip], "nobody"))).toContain("can't find");
  await refused(ask("bob", "ada", "x".repeat(201)));
  await refused(as(null, () => addPersonAction({ username: "bob", boards: seats(trip) })));
  await refused(as(null, () => askForAccessAction({ username: "bob" })));
  expect(db.select().from(boardViewer).all()).toEqual([]);
});

it("never shows emails, phone numbers or other viewers to a viewer", async () => {
  await ok(share([trip], "bob"));
  await ok(share([trip], "eve"));
  await ok(ask("bob", "ada"));
  const forBob = JSON.stringify([
    openBoard("bob", trip), listSharedBoards("bob"), listMyRequests("bob"), listViewers("bob"), listWaiting("bob"), listBlocked("bob"),
  ]);
  const forAda = JSON.stringify([listViewers("ada"), listWaiting("ada")]);
  for (const text of [forBob, forAda]) expect(text).not.toMatch(/private\.example|555-0100/);
  expect(forBob).not.toMatch(/eve/i);
});

it("limits how many usernames someone can try", async () => {
  for (let i = 0; i < MAX_LOOKUPS; i++) expect(await refused(ask("eve", `nobody${i}`))).toContain("can't find");
  expect(await refused(ask("eve", "ada"))).toContain("Wait 10 minutes");
  expect(await refused(as("eve", () => addPersonAction({ username: "ada", boards: seats(createBoard("eve", { name: "E" }).id) })))).toContain("Wait");
  await ok(ask("bob", "ada")); // Other people aren't affected.
  db.update(rateLimit).set({ lastRequest: Date.now() - 10 * 60 * 1000 }).run();
  await ok(ask("eve", "ada"));
});

it("cleans up with the board and the account", async () => {
  await ok(share([trip, secret]));
  deleteBoard("ada", trip);
  expect(db.select().from(boardViewer).all()).toMatchObject([{ boardId: secret }]);
  await ok(ask("eve"));
  await ok(as("ada", () => blockAction("eve")));
  await ok(ask("bob"));
  db.delete(user).run();
  expect([boardViewer, accessRequest, block, board].map((t) => db.select().from(t).all().length)).toEqual([0, 0, 0, 0]);
});
