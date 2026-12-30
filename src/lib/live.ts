import "server-only";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import { and, eq, gt } from "drizzle-orm";
import { type WebSocket, WebSocketServer } from "ws";
import { NO_ACCESS } from "@/config/live";
import { db } from "@/db";
import { session } from "@/db/schema";
import { APP_URL } from "./app-url";
import { auth } from "./auth";
import { openBoard } from "./board-access";

// The open lines (WebSockets) between the server and the pages that show a shared board.
// server.mjs passes every connection to /live?board=ID on to connect() below.
// A line is only a doorbell: it says that something changed, never what. The page then asks for the details.

/** One open page. */
type Seat = { socket: WebSocket; userId: string; sessionId: string; boardId: string; /** Answered the last check. */ answers: boolean };

/** Enough for many tabs, but one person can't use up the server. */
export const MAX_SEATS = 20;
/** How often to check that every line still works, and that its owner may still listen. */
const CHECK_EVERY = 30_000;

// Next.js can load this file more than once, so everything shared is kept in one place.
type Live = { seats: Set<Seat>; ringing: Set<string>; server: WebSocketServer; connect: typeof connect };
const store = globalThis as unknown as { traloLive?: Live };
if (!store.traloLive) setInterval(() => checkSeats(), CHECK_EVERY).unref();
const live = (store.traloLive ??= {
  seats: new Set(),
  ringing: new Set(),
  // Pages only listen, so anything longer than this is refused.
  server: new WebSocketServer({ noServer: true, maxPayload: 1024 }),
  connect,
});

/** Who is calling, from their login cookie. It doesn't make the login last longer. */
async function whoIs(request: IncomingMessage) {
  const headers = new Headers({ cookie: request.headers.cookie ?? "" });
  return (await auth.api.getSession({ headers, query: { disableRefresh: true } }))?.session;
}

/** Checks who is calling before the line opens. Everyone who may not see the board is refused. */
export async function connect(request: IncomingMessage, line: Duplex, head: Buffer) {
  const refuse = (answer: string) => void line.end(`HTTP/1.1 ${answer}\r\nConnection: close\r\n\r\n`);
  line.on("error", () => line.destroy());
  try {
    // Browsers send the cookie from any website, so another site could try to listen in.
    if (request.headers.origin !== new URL(APP_URL).origin) return refuse("403 Forbidden");
    const login = await whoIs(request);
    if (!login) return refuse("401 Unauthorized");
    const { id: sessionId, userId } = login;
    const boardId = new URL(request.url ?? "/", APP_URL).searchParams.get("board") ?? "";
    // The same answer for strangers and for missing boards.
    if (!openBoard(userId, boardId)) return refuse("404 Not Found");
    if ([...live.seats].filter((s) => s.userId === userId).length >= MAX_SEATS) return refuse("429 Too Many Requests");
    if (line.destroyed) return; // They left while we were checking.
    live.server.handleUpgrade(request, line, head, (socket) => {
      const seat: Seat = { socket, userId, sessionId, boardId, answers: true };
      live.seats.add(seat);
      socket.on("pong", () => (seat.answers = true)); // Browsers answer a ping by themselves.
      socket.on("close", () => live.seats.delete(seat));
      socket.on("error", () => socket.terminate());
    });
  } catch (error) {
    console.error("A live connection failed", error);
    refuse("500 Internal Server Error");
  }
}

/** Still logged in, and still allowed to see the board? Both can change while a line is open. */
function mayStay({ userId, sessionId, boardId }: Seat) {
  const isLoggedIn = db
    .select({ id: session.id })
    .from(session)
    .where(and(eq(session.id, sessionId), gt(session.expiresAt, new Date())))
    .get();
  return !!isLoggedIn && !!openBoard(userId, boardId);
}

/** Tells every page showing this board to look for changes. Call it after changing anything they can see. */
export function ring(boardId: string) {
  if (live.ringing.has(boardId)) return; // One ring is enough for several changes at once.
  live.ringing.add(boardId);
  // Waits until the code that called this is done, so the change is saved before anyone asks for it.
  setTimeout(() => {
    live.ringing.delete(boardId);
    for (const seat of live.seats) {
      if (seat.boardId !== boardId) continue;
      safely(seat, () => {
        seat.socket.send("changed");
        if (!mayStay(seat)) seat.socket.close(NO_ACCESS);
      });
    }
  }, 0);
}

/** Closes lines that stopped working, and those of people who logged out or lost access. */
export function checkSeats() {
  for (const seat of live.seats) {
    safely(seat, () => {
      if (!seat.answers) return seat.socket.terminate(); // Their computer or internet is gone.
      if (!mayStay(seat)) {
        seat.socket.send("changed"); // One last ring, so their page finds out.
        return seat.socket.close(NO_ACCESS);
      }
      seat.answers = false;
      seat.socket.ping();
    });
  }
}

/** If we can't be sure that someone may listen, their line ends. */
function safely(seat: Seat, run: () => void) {
  try {
    run();
  } catch (error) {
    console.error("A live connection failed", error);
    seat.socket.terminate();
  }
}

/** How many pages have this board open. */
export const countSeats = (boardId: string) => [...live.seats].filter((s) => s.boardId === boardId).length;
