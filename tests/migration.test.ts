import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { expect, it } from "vitest";

function withOldDatabase(count: number, run: (sqlite: Database.Database) => void) {
  const folder = mkdtempSync(join(tmpdir(), "tralo-migration-"));
  const sqlite = new Database(":memory:");
  try {
    cpSync("drizzle", folder, { recursive: true });
    const journal = join(folder, "meta", "_journal.json");
    const steps = JSON.parse(readFileSync(journal, "utf8"));
    writeFileSync(journal, JSON.stringify({ ...steps, entries: steps.entries.slice(0, count) }));
    sqlite.pragma("foreign_keys = ON");
    migrate(drizzle(sqlite), { migrationsFolder: folder });
    run(sqlite);
    expect(sqlite.pragma("foreign_key_check")).toEqual([]);
  } finally {
    sqlite.close();
    rmSync(folder, { recursive: true, force: true });
  }
}

it("keeps people a board was shared with as viewers", () => {
  withOldDatabase(7, (sqlite) => {
    sqlite.exec(`
      insert into user (id, name, first_name, last_name, email, created_at, updated_at) values ('ada', 'Ada', 'Ada', 'L', 'a@example.com', 0, 0), ('bob', 'Bob', 'Bob', 'T', 'b@example.com', 0, 0);
      insert into board (id, user_id, name, created_at) values ('b1', 'ada', 'One', 0);
      insert into board_viewer (board_id, user_id, created_at) values ('b1', 'bob', 0);
    `);
    migrate(drizzle(sqlite), { migrationsFolder: "drizzle" });
    expect(sqlite.prepare("select role from board_viewer").pluck().all()).toEqual(["viewer"]);
    expect(sqlite.prepare("select editors_delete_cards + editors_manage_lists + editors_manage_labels + editors_change_look from board").pluck().get()).toBe(0);
  });
});

it("turns old card colors into labels without losing anything", () => {
  // A database as it was before labels existed: only the first four steps.
  withOldDatabase(4, (sqlite) => {
    sqlite.exec(`
      insert into user (id, name, first_name, last_name, email, created_at, updated_at) values ('ada', 'Ada', 'Ada', 'L', 'a@example.com', 0, 0);
      insert into board (id, user_id, name, created_at) values ('b1', 'ada', 'One', 0), ('b2', 'ada', 'Two', 0);
      insert into list (id, board_id, name, position) values ('l1', 'b1', 'To do', 1), ('l2', 'b1', 'Done', 2), ('l3', 'b2', 'To do', 1);
      insert into card (id, list_id, title, sticker, color, position) values
        ('c1', 'l1', 'Sky one', 'fire', 'sky', 1), ('c2', 'l2', 'Sky two', null, 'sky', 1),
        ('c3', 'l1', 'Violet', null, 'violet', 2), ('c4', 'l1', 'Plain', null, null, 3), ('c5', 'l3', 'Other board', null, 'sky', 1);
      insert into image (id, board_id, card_id, data, created_at) values ('i1', 'b1', 'c1', x'01', 0);
    `);

    migrate(drizzle(sqlite), { migrationsFolder: "drizzle" });

    expect(sqlite.prepare("select board_id, name, color from label order by board_id, name").raw().all()).toEqual([
      ["b1", "Sky blue", "sky"], ["b1", "Violet", "violet"], ["b2", "Sky blue", "sky"],
    ]);
    expect(
      sqlite
        .prepare("select cl.card_id, l.board_id, l.color from card_label cl join label l on l.id = cl.label_id order by 1")
        .raw()
        .all(),
    ).toEqual([["c1", "b1", "sky"], ["c2", "b1", "sky"], ["c3", "b1", "violet"], ["c5", "b2", "sky"]]);
    expect(sqlite.prepare("select id, title, sticker from card order by id").raw().all()).toEqual([
      ["c1", "Sky one", "fire"], ["c2", "Sky two", null], ["c3", "Violet", null], ["c4", "Plain", null], ["c5", "Other board", null],
    ]);
    expect(sqlite.prepare("select count(*) from image").pluck().get()).toBe(1);
    expect(sqlite.prepare("select due_times from user").pluck().get()).toBe(0);
  });
});
