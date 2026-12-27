import { existsSync } from "node:fs";
import { expect, it } from "vitest";
import { SHADES } from "@/components/look";
import { COVERS, coverPath } from "@/config/covers";
import { COLORS } from "@/config/looks";
import { getProgress } from "@/lib/fun";
import { boardSchema, cardEditSchema, listSchema } from "@/lib/validation";

it("accepts only the choices on offer", () => {
  const card = { title: "Card", listId: "list" };
  expect(boardSchema.parse({ name: "A", cover: "lake", icon: "" })).toEqual({ name: "A", cover: "lake", icon: null });
  expect(boardSchema.parse({ name: "A" }).cover).toBeUndefined(); // Left out means unchanged.
  expect(cardEditSchema.parse({ ...card, sticker: "fire", color: "sky" })).toMatchObject({ sticker: "fire", color: "sky" });
  expect(boardSchema.safeParse({ name: "A", cover: "../../secret" }).success).toBe(false);
  expect(boardSchema.safeParse({ name: "A", icon: "toString" }).success).toBe(false);
  expect(listSchema.safeParse({ name: "A", icon: "nope" }).success).toBe(false);
  expect(cardEditSchema.safeParse({ ...card, sticker: "<b>" }).success).toBe(false);
  expect(cardEditSchema.safeParse({ ...card, color: "red" }).success).toBe(false);
});

it("has a file for every cover and shades for every color", () => {
  for (const cover of COVERS) expect(existsSync(`public${coverPath(cover.id)}`)).toBe(true);
  for (const color of COLORS) expect(SHADES[color.id]).toBeDefined();
});

it("measures progress by the Done list, in any capitals", () => {
  const list = (name: string, cards: number) => ({ name, cards: Array(cards).fill(0) });
  expect(getProgress([list("To do", 5), list(" DONE ", 3)])).toMatchObject({ done: 3, total: 8 });
  expect(getProgress([list("done", 2)])).toMatchObject({ done: 2, total: 2 });
  expect(getProgress([list("To do", 5)])).toBeNull();
  expect(getProgress([list("Done", 0)])).toBeNull();
});
