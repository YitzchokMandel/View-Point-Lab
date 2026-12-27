import sharp from "sharp";
import { beforeAll, beforeEach, expect, it, vi } from "vitest";
import { db, runMigrations } from "@/db";
import { image, user } from "@/db/schema";

// The login is just a header here; the real login has its own tests.
vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: async ({ headers }: { headers: Headers }) => {
        const id = headers.get("x-user");
        return id ? { user: { id } } : null;
      },
    },
  },
}));

import { DELETE, GET } from "@/app/api/images/[id]/route";
import { POST } from "@/app/api/images/route";
import { MAX_UPLOAD_BYTES } from "@/config/uploads";
import { createBoard, createCard, createList, deleteBoard, deleteCard, deleteList, getBoard, getLists } from "@/lib/boards";
import { MAX_IMAGES } from "@/lib/images";

const ORIGIN = "http://localhost:3000";
let boardId: string, listId: string, cardId: string, photo: Buffer;

beforeAll(async () => {
  runMigrations();
  photo = await sharp({ create: { width: 2400, height: 1200, channels: 3, background: "#3b9fdc" } })
    .withExif({ IFD0: { Copyright: "SECRET-PLACE" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "40/1 26/1 46/1" } })
    .jpeg()
    .toBuffer();
});
beforeEach(() => {
  db.delete(user).run();
  const now = new Date();
  for (const id of ["ada", "bob"]) {
    db.insert(user)
      .values({ id, name: id, firstName: id, lastName: id, email: `${id}@example.com`, createdAt: now, updatedAt: now })
      .run();
  }
  boardId = createBoard("ada", { name: "Board" }).id;
  listId = createList("ada", boardId, { name: "To do" })!;
  cardId = createCard("ada", listId, "Card")!;
});

const headers = (who: string | null, origin = ORIGIN): Record<string, string> => (who ? { origin, "x-user": who } : { origin });
const upload = (target: string, file: Buffer | ReadableStream = photo, who: string | null = "ada", origin = ORIGIN) =>
  POST(
    new Request(`${ORIGIN}/api/images?${target}`, {
      method: "POST",
      headers: headers(who, origin),
      body: file instanceof Buffer ? new Uint8Array(file) : file,
      duplex: "half",
    } as RequestInit),
  );
const at = (id: string) => ({ params: Promise.resolve({ id }) });
const view = (id: string, who: string | null) => GET(new Request(`${ORIGIN}/api/images/${id}`, { headers: headers(who) }), at(id));
const remove = (id: string, who: string | null, origin = ORIGIN) =>
  DELETE(new Request(`${ORIGIN}/api/images/${id}`, { method: "DELETE", headers: headers(who, origin) }), at(id));
const stored = () => db.select({ id: image.id }).from(image).all().length;

it("resizes a picture and drops where it was taken", async () => {
  expect(photo.includes("SECRET-PLACE")).toBe(true);
  const { id } = await (await upload(`card=${cardId}`)).json();
  const shown = await view(id, "ada");
  expect(shown.status).toBe(200);
  expect(shown.headers.get("content-type")).toBe("image/webp");
  expect(shown.headers.get("cache-control")).toContain("private");
  const file = Buffer.from(await shown.arrayBuffer());
  const details = await sharp(file).metadata();
  expect(details).toMatchObject({ format: "webp", width: 1600, height: 800 });
  expect(details).not.toHaveProperty("exif");
  expect(file.includes("SECRET-PLACE")).toBe(false);
  expect(getLists("ada", boardId)[0].cards[0].imageId).toBe(id);
  expect(getBoard("ada", boardId)!.coverImageId).toBeNull();
});

it("shows and removes pictures only for their owner", async () => {
  const { id } = await (await upload(`board=${boardId}`)).json();
  expect(getBoard("ada", boardId)!.coverImageId).toBe(id);
  for (const who of ["bob", null]) {
    expect((await view(id, who)).status).toBe(404);
    expect((await remove(id, who)).status).toBe(who ? 404 : 401);
    expect((await upload(`board=${boardId}`, photo, who)).status).toBe(who ? 404 : 401);
    expect((await upload(`card=${cardId}`, photo, who)).status).toBe(who ? 404 : 401);
  }
  expect((await upload(`board=${boardId}`, photo, "ada", "https://evil.example")).status).toBe(403);
  expect((await remove(id, "ada", "https://evil.example")).status).toBe(403);
  expect(stored()).toBe(1);
  expect((await remove(id, "ada")).status).toBe(200);
  expect(stored()).toBe(0);
});

it("refuses files that aren't real pictures", async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"><script>alert(1)</script></svg>');
  const gif = await sharp(photo).resize(10).gif().toBuffer();
  const broken = Buffer.concat([photo.subarray(0, 20), Buffer.from("not really a picture")]);
  for (const file of [svg, gif, broken, Buffer.from("hello"), Buffer.alloc(0)]) {
    expect((await upload(`card=${cardId}`, file)).status).toBe(400);
  }
  expect(stored()).toBe(0);
});

it("stops reading a file that is too big, even if its size isn't stated", async () => {
  expect((await upload(`card=${cardId}`, Buffer.alloc(MAX_UPLOAD_BYTES + 1))).status).toBe(413);
  let sent = 0;
  const endless = new ReadableStream({
    pull(controller) {
      sent += 1024 * 1024;
      controller.enqueue(new Uint8Array(1024 * 1024));
    },
  });
  expect((await upload(`card=${cardId}`, endless)).status).toBe(413);
  expect(sent).toBeLessThan(MAX_UPLOAD_BYTES * 2);
});

it("replaces the earlier picture and keeps to the limit", async () => {
  const first = (await (await upload(`card=${cardId}`)).json()).id;
  const second = (await (await upload(`card=${cardId}`)).json()).id;
  expect((await view(first, "ada")).status).toBe(404);
  expect((await view(second, "ada")).status).toBe(200);
  for (let i = stored(); i < MAX_IMAGES; i++) {
    const extra = createCard("ada", listId, `Card ${i}`)!;
    db.insert(image).values({ id: `extra-${i}`, boardId, cardId: extra, data: Buffer.from("x"), createdAt: new Date() }).run();
  }
  expect((await upload(`board=${boardId}`)).status).toBe(409);
  expect((await upload(`card=${cardId}`)).status).toBe(200); // Replacing is still fine.
  expect(stored()).toBe(MAX_IMAGES);
});

it("deletes pictures along with their card, list or board", async () => {
  await upload(`board=${boardId}`);
  await upload(`card=${cardId}`);
  deleteCard("ada", cardId);
  expect(stored()).toBe(1);
  await upload(`card=${createCard("ada", listId, "Another")}`);
  expect(stored()).toBe(2);
  deleteList("ada", listId);
  expect(stored()).toBe(1);
  deleteBoard("ada", boardId);
  expect(stored()).toBe(0);
});
