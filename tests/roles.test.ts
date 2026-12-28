import sharp from "sharp";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { db, runMigrations } from "@/db";
import { boardChange, boardViewer, user } from "@/db/schema";

const login = vi.hoisted(() => ({ id: null as string | null }));
const session = async () => (login.id ? { user: { id: login.id } } : null);
vi.mock("@/lib/session", () => ({ getSession: () => session() }));
vi.mock("@/lib/auth", () => ({ auth: { api: { getSession: () => session() } } }));
vi.mock("next/cache", () => ({ refresh: () => {} }));

import * as actions from "@/app/(member)/boards/actions";
import { addPersonAction, approveAction, askForAccessAction, setRoleAction, setSwitchesAction } from "@/app/(member)/people/actions";
import { GET } from "@/app/api/boards/[id]/changes/route";
import { type Action, SWITCHES, type Switch } from "@/config/roles";
import { can, openBoard } from "@/lib/board-access";
import { createBoard, createCard, createList, getLists, moveCard } from "@/lib/boards";
import { addComment, createLabel, addItem, getDueCards, getLabels } from "@/lib/card-details";
import { deleteImage, MAX_IMAGES, saveImage } from "@/lib/images";
import { listWaiting, removePerson } from "@/lib/sharing";

const OFF = { deleteCards: false, manageLists: false, manageLabels: false, changeLook: false };
let boardId: string, full: string, empty: string, cardId: string, photo: Buffer;

beforeAll(async () => {
  runMigrations();
  photo = await sharp({ create: { width: 9, height: 9, channels: 3, background: "#fff" } }).webp().toBuffer();
});
function setUp() {
  db.delete(user).run();
  const now = new Date();
  for (const id of ["ada", "bob", "eve", "stranger"]) {
    db.insert(user)
      .values({ id, name: `${id} Test`, firstName: id, lastName: "Test", email: `${id}@private.example`, phone: "555-0100-999", username: id, displayUsername: id, createdAt: now, updatedAt: now })
      .run();
  }
  boardId = createBoard("ada", { name: "Trip" }).id;
  full = createList("ada", boardId, { name: "To do" })!;
  empty = createList("ada", boardId, { name: "Done" })!;
  cardId = createCard("ada", full, "Pack")!;
  createLabel("ada", boardId, { name: "Urgent", color: "sky" });
  addItem("ada", cardId, { text: "Socks" });
  addComment("ada", cardId, { text: "Two pairs" });
  db.insert(boardViewer).values([{ boardId, userId: "bob", role: "editor", createdAt: now }, { boardId, userId: "eve", role: "viewer", createdAt: now }]).run();
}
beforeEach(setUp);

const as = <T>(who: string | null, run: () => T) => {
  login.id = who;
  return run();
};
const switchOn = (...on: Switch[]) => as("ada", () => setSwitchesAction(boardId, { ...OFF, ...Object.fromEntries(on.map((s) => [s, true])) }));
const card = () => getLists("ada", boardId).flatMap((l) => l.cards).find((c) => c.id === cardId)!;
const edit = (more = {}) => actions.updateCardAction(cardId, { title: "Pack bags", listId: full, ...more });
const poll = (who: string | null, after: number | string = 0) =>
  as(who, () => GET(new Request(`http://localhost:3000/api/boards/${boardId}/changes?after=${after}`), { params: Promise.resolve({ id: boardId }) }));

// Who may use each action. A new board action fails here until someone decides.
const needs: Record<string, Action | "owner"> = {
  updateBoardAction: "changeLook", deleteBoardAction: "owner",
  createListAction: "manageLists", updateListAction: "manageLists", deleteListAction: "manageLists",
  createCardAction: "editCards", updateCardAction: "editCards", moveCardAction: "editCards", deleteCardAction: "deleteCards",
  createLabelAction: "manageLabels", updateLabelAction: "manageLabels", deleteLabelAction: "manageLabels", setCardLabelAction: "editCards",
  addItemAction: "editCards", updateItemAction: "editCards", moveItemAction: "editCards", deleteItemAction: "editCards",
  setCardMemberAction: "editCards", addCommentAction: "editCards",
  deleteCommentAction: "owner", // Of someone else's comment. Authors can delete their own: see card-details.test.ts.
};
function attempt(name: string) {
  const labelId = getLabels("ada", boardId)[0].id;
  const itemId = card().checklist[0].id;
  const args: Record<string, unknown[]> = {
    updateBoardAction: [boardId, { name: "x" }], deleteBoardAction: [boardId],
    createListAction: [boardId, { name: "x" }], updateListAction: [full, { name: "x" }], deleteListAction: [empty],
    createCardAction: [full, { title: "x" }], updateCardAction: [cardId, { title: "x", listId: full }],
    moveCardAction: [cardId, { listId: empty, beforeId: null }], deleteCardAction: [cardId],
    createLabelAction: [boardId, { name: "x", color: "sky" }], updateLabelAction: [labelId, { name: "x", color: "sky" }],
    deleteLabelAction: [labelId], setCardLabelAction: [cardId, { labelId, on: true }],
    addItemAction: [cardId, { text: "x" }], updateItemAction: [itemId, { done: true }], moveItemAction: [itemId, { by: 1 }], deleteItemAction: [itemId],
    setCardMemberAction: [cardId, { memberId: "eve", on: true }], addCommentAction: [cardId, { text: "x" }],
    deleteCommentAction: [card().comments[0].id],
  };
  return (actions as unknown as Record<string, (...a: unknown[]) => Promise<{ error?: string }>>)[name](...args[name]);
}

it("covers every board action", () => {
  expect(Object.keys(needs).sort()).toEqual(Object.keys(actions).filter((n) => n !== "createBoardAction").sort());
});

const all = SWITCHES.map((s) => s.id);
it.each<[string, string, Switch[]]>([
  ["owner", "ada", []], ["viewer", "eve", all], ["stranger", "stranger", all], ["editor, all off", "bob", []], ["editor, all on", "bob", all],
  ...all.map((s): [string, string, Switch[]] => [`editor with ${s}`, "bob", [s]]),
])("allows exactly what the table says: %s", async (_, who, on) => {
  for (const [name, need] of Object.entries(needs)) {
    setUp();
    await switchOn(...on);
    const allowed = who === "ada" || (who === "bob" && need !== "owner" && (need === "editCards" || on.includes(need)));
    login.id = who;
    expect((await attempt(name)).error === undefined, `${who} ${name}`).toBe(allowed);
  }
});

it("needs both switches for an editor to delete a list that holds cards", async () => {
  await switchOn("manageLists");
  expect((await as("bob", () => actions.deleteListAction(full))).error).toContain("only delete empty lists");
  expect(card()).toBeTruthy();
  await switchOn("manageLists", "deleteCards");
  expect((await as("bob", () => actions.deleteListAction(full))).error).toBeUndefined();
});

it("leaves sharing to the owner, and applies role changes at once", async () => {
  const seat = { boardId, role: "editor" };
  for (const who of ["bob", "eve", "stranger"]) {
    login.id = who;
    for (const run of [
      () => setRoleAction(who, seat), () => setRoleAction("eve", seat), () => setSwitchesAction(boardId, { ...OFF, deleteCards: true }),
      () => addPersonAction({ username: "stranger", boards: [seat] }),
    ]) expect((await run()).error).toBeTruthy();
  }
  expect(can("eve", boardId, "editCards")).toBe(false);
  expect((await as("ada", () => setRoleAction("stranger", seat))).error).toBeTruthy(); // Not on the board.
  await as("ada", () => setRoleAction("eve", { ...seat, switches: { ...OFF, deleteCards: true } }));
  expect([can("eve", boardId, "deleteCards"), can("eve", boardId, "manageLists")]).toEqual([true, false]);
  await as("ada", () => setRoleAction("bob", { boardId, role: "viewer" }));
  expect((await as("bob", () => edit())).error).toBeTruthy();
  removePerson("ada", "eve");
  expect(openBoard("eve", boardId)).toBeUndefined();
  expect(can("bob", boardId, "toString" as Action)).toBe(false);
});

it("lets people ask for a role, and the owner give another", async () => {
  await as("stranger", () => askForAccessAction({ username: "ada", role: "editor" }));
  expect(listWaiting("ada")).toMatchObject([{ id: "stranger", role: "editor" }]);
  expect((await as("stranger", () => askForAccessAction({ username: "ada", role: "owner" }))).error).toBeTruthy();
  expect((await as("ada", () => approveAction("stranger", { boards: [{ boardId, role: "owner" }] }))).error).toBeTruthy();
  await as("ada", () => approveAction("stranger", { boards: [{ boardId, role: "viewer" }] }));
  expect(openBoard("stranger", boardId)?.role).toBe("viewer");
});

it("warns instead of overwriting a newer card", async () => {
  const { version } = card();
  login.id = "bob";
  expect((await edit({ version })).error).toBeUndefined();
  expect(card()).toMatchObject({ title: "Pack bags", changedBy: "bob Test" });
  login.id = "ada";
  expect(await edit({ version, title: "Mine" })).toMatchObject({ clash: true });
  expect(card().title).toBe("Pack bags");
  expect((await edit({ title: "Mine" })).error).toBeUndefined(); // Save mine anyway.
  expect(card().title).toBe("Mine");
  const before = card().version;
  await actions.addItemAction(cardId, { text: "Hat" }); // Saves at once, so it's no clash.
  expect(card().version).toBe(before);
  moveCard("bob", cardId, { listId: empty, beforeId: null });
  expect(await edit({ version: before })).toMatchObject({ clash: true });
});

it("tells people on the board what others did, and nobody else", async () => {
  db.delete(boardChange).run();
  moveCard("bob", cardId, { listId: empty, beforeId: null });
  const seen = await (await poll("ada")).json();
  expect(seen.changes).toEqual([{ name: "bob Test", text: 'moved "Pack" to Done' }]);
  expect(JSON.stringify(seen)).not.toMatch(/private\.example|555-0100|eve/);
  expect((await (await poll("bob")).json()).changes).toEqual([]);
  expect((await (await poll("eve")).json()).changes).toHaveLength(1);
  expect((await (await poll("ada", seen.latest)).json()).changes).toEqual([]);
  expect([(await poll("stranger")).status, (await poll(null)).status, (await poll("ada", "x")).status]).toEqual([404, 404, 400]);
  db.insert(boardViewer).values({ boardId, userId: "stranger", createdAt: new Date(Date.now() + 5000) }).run();
  expect((await (await poll("stranger")).json()).changes).toEqual([]); // It happened before they joined.
  db.update(boardChange).set({ createdAt: new Date(Date.now() - 25 * 3600_000) }).run();
  createCard("ada", full, "New");
  expect(db.select().from(boardChange).all()).toHaveLength(1);
});

it("counts an editor's pictures towards the owner, and needs the switch for the cover", async () => {
  expect(saveImage("bob", { boardId }, photo)).toBe("missing");
  for (let i = 0; i < MAX_IMAGES; i++) expect(saveImage("bob", { cardId: createCard("bob", full, `c${i}`)! }, photo)).toHaveProperty("id");
  expect(saveImage("bob", { cardId }, photo)).toBe("full");
  expect(saveImage("bob", { boardId: createBoard("bob", { name: "Own" }).id }, photo)).toHaveProperty("id");
  const { imageId } = getLists("ada", boardId)[0].cards.find((c) => c.imageId)!;
  expect(deleteImage("eve", imageId!)).toBe(false);
  expect(deleteImage("bob", imageId!)).toBe(true);
});

it("shows due cards to editors but not viewers, and keeps cards when an account goes", async () => {
  await as("bob", () => edit({ dueDate: "2027-01-05" }));
  expect([getDueCards("ada"), getDueCards("bob"), getDueCards("eve")].map((c) => c.length)).toEqual([1, 1, 0]);
  const { eq } = await import("drizzle-orm");
  db.delete(user).where(eq(user.id, "bob")).run();
  expect(card()).toMatchObject({ title: "Pack bags", changedBy: null });
});
