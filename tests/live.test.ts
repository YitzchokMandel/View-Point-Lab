import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { eq } from "drizzle-orm";
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { WebSocket } from "ws";
import { NO_ACCESS } from "@/config/live";
import { db, runMigrations } from "@/db";
import { boardViewer, rateLimit, session, user } from "@/db/schema";
import { auth } from "@/lib/auth";
import { createBoard, createCard, createList, deleteBoard } from "@/lib/boards";
import { checkSeats, connect, countSeats, MAX_SEATS } from "@/lib/live";
import { blockPerson, leaveBoard, removeFromBoard, removePerson, setBoards, setRole, setSwitches } from "@/lib/sharing";

const ORIGIN = "http://localhost:3000";
let server: Server, boardId: string;
const people: Record<string, { id: string; cookie: string }> = {};
const open: WebSocket[] = [];

async function signUp(username: string) {
  const response = await auth.handler(
    new Request(`${ORIGIN}/api/auth/sign-up/email`, {
      method: "POST",
      body: JSON.stringify({ name: "x", firstName: username, lastName: "Test", username, email: `${username}@example.com`, password: "first password", phone: "" }),
      headers: { "content-type": "application/json", origin: ORIGIN },
    }),
  );
  const cookie = response.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  people[username] = { id: (await response.json()).user.id, cookie };
}

/** Calls the server like a page would. Gives the open line, or the number the server refused with. */
function call(who: string | null, { board = boardId, origin = ORIGIN } = {}) {
  const socket = new WebSocket(`ws://localhost:${(server.address() as AddressInfo).port}/live?board=${board}`, {
    headers: { origin, cookie: who ? people[who].cookie : "" },
  });
  open.push(socket);
  return new Promise<WebSocket | number>((resolve, reject) => {
    socket.on("open", () => resolve(socket));
    socket.on("unexpected-response", (_, response) => resolve(response.statusCode!));
    socket.on("error", reject);
  });
}

/** Opens a line and writes down everything that comes through it. */
async function listen(who: string, board = boardId) {
  const socket = await call(who, { board });
  if (typeof socket === "number") throw new Error(`Refused: ${socket}`);
  const heard: (string | number)[] = [];
  socket.on("message", (text) => heard.push(String(text)));
  socket.on("close", (code) => heard.push(code));
  return heard;
}
const soon = (check: () => void) => vi.waitFor(check, { timeout: 2000, interval: 5 });
const aMoment = () => new Promise((done) => setTimeout(done, 50));

beforeAll(async () => {
  runMigrations();
  server = createServer().on("upgrade", connect);
  await new Promise<void>((done) => server.listen(0, "localhost", done));
});
beforeEach(async () => {
  db.delete(user).run();
  db.delete(rateLimit).run();
  for (const name of ["ada", "bob", "stranger"]) await signUp(name);
  boardId = createBoard(people.ada.id, { name: "Trip" }).id;
  db.insert(boardViewer).values({ boardId, userId: people.bob.id, role: "viewer", createdAt: new Date() }).run();
});
afterEach(async () => {
  for (const socket of open.splice(0)) socket.terminate();
  await vi.waitFor(() => expect(countSeats(boardId)).toBe(0));
});
afterAll(() => void server.close());

it("connects the owner and people the board is shared with, and notices when they leave", async () => {
  const ada = await call("ada");
  expect(ada).toBeInstanceOf(WebSocket);
  expect(await call("bob")).toBeInstanceOf(WebSocket);
  expect(countSeats(boardId)).toBe(2);
  (ada as WebSocket).close();
  await vi.waitFor(() => expect(countSeats(boardId)).toBe(1));
});

it("refuses strangers, missing boards, logged-out people and other websites", async () => {
  expect(await call("stranger")).toBe(404);
  expect(await call("ada", { board: "missing" })).toBe(404);
  expect(await call(null)).toBe(401);
  expect(await call("ada", { origin: "https://evil.example" })).toBe(403);
  db.delete(session).run();
  expect(await call("ada")).toBe(401);
  expect(countSeats(boardId)).toBe(0);
});

it("limits how many lines one person can open", async () => {
  for (let i = 0; i < MAX_SEATS; i++) expect(await call("ada")).toBeInstanceOf(WebSocket);
  expect(await call("ada")).toBe(429);
  expect(await call("bob")).toBeInstanceOf(WebSocket); // Others aren't affected.
});

it("rings everyone on the board after a change, once, and nobody else", async () => {
  const other = createBoard(people.ada.id, { name: "Other" }).id;
  const [ada, bob, elsewhere] = [await listen("ada"), await listen("bob"), await listen("ada", other)];
  const list = createList(people.ada.id, boardId, { name: "To do" })!;
  createCard(people.ada.id, list, "Secret plan"); // Two changes at once are one ring.
  await soon(() => expect([ada, bob]).toEqual([["changed"], ["changed"]])); // Never says what changed.
  createCard(people.ada.id, list, "Another");
  await soon(() => expect(bob).toEqual(["changed", "changed"]));
  await aMoment();
  expect([ada, elsewhere]).toEqual([["changed", "changed"], []]);
});

it("rings when a role or a switch changes", async () => {
  const bob = await listen("bob");
  setRole(people.ada.id, people.bob.id, { boardId, role: "editor", switches: undefined });
  await soon(() => expect(bob).toEqual(["changed"]));
  setSwitches(people.ada.id, boardId, { deleteCards: true, manageLists: false, manageLabels: false, changeLook: false });
  await soon(() => expect(bob).toEqual(["changed", "changed"]));
});

it.each<[string, () => unknown]>([
  ["removed from the board", () => removeFromBoard(people.ada.id, people.bob.id, { boardId })],
  ["removed from all boards", () => removePerson(people.ada.id, people.bob.id)],
  ["moved to another board", () => setBoards(people.ada.id, people.bob.id, { boards: [{ boardId: createBoard(people.ada.id, { name: "B" }).id, role: "viewer", switches: undefined }] })],
  ["blocked", () => blockPerson(people.ada.id, people.bob.id)],
  ["leaving", () => leaveBoard(people.bob.id, boardId)],
])("gives someone %s one last ring, then closes only their line", async (_, end) => {
  const [ada, bob] = [await listen("ada"), await listen("bob")];
  end();
  await soon(() => expect(bob).toEqual(["changed", NO_ACCESS]));
  expect(ada).toEqual(["changed"]);
});

it("closes every line when the board is deleted", async () => {
  const [ada, bob] = [await listen("ada"), await listen("bob")];
  deleteBoard(people.ada.id, boardId);
  await soon(() => expect([ada, bob]).toEqual([["changed", NO_ACCESS], ["changed", NO_ACCESS]]));
});

it("closes the line of someone who logged out", async () => {
  const bob = await listen("bob");
  await auth.handler(new Request(`${ORIGIN}/api/auth/sign-out`, { method: "POST", body: "{}", headers: { "content-type": "application/json", origin: ORIGIN, cookie: people.bob.cookie } }));
  createList(people.ada.id, boardId, { name: "To do" });
  await soon(() => expect(bob).toEqual(["changed", NO_ACCESS]));
});

it("checks now and then who logged out, even if nothing changes on the board", async () => {
  const [ada, bob] = [await listen("ada"), await listen("bob")];
  checkSeats();
  await aMoment();
  expect([ada, bob]).toEqual([[], []]);
  db.delete(session).where(eq(session.userId, people.bob.id)).run();
  checkSeats();
  await soon(() => expect(bob).toEqual(["changed", NO_ACCESS]));
  expect(ada).toEqual([]);
});

it("drops lines that stopped answering, and keeps the others", async () => {
  await listen("ada");
  const gone = (await call("bob")) as WebSocket;
  gone.pause(); // Like a computer that lost its internet: it never says goodbye.
  checkSeats();
  await aMoment();
  expect(countSeats(boardId)).toBe(2);
  checkSeats();
  await soon(() => expect(countSeats(boardId)).toBe(1));
});
