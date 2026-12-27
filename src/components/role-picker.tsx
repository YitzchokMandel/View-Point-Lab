"use client";

import { useState } from "react";
import { type Role, ROLES, SWITCHES, type Switches } from "@/config/roles";
import type { Seat } from "@/lib/validation";

export type SharedBoard = Switches & { id: string; name: string; hasEditors: boolean };

const select = "min-h-11 rounded-lg border border-field bg-white px-3 py-2";

function readSwitches(data: FormData, boardId: string): Switches {
  const on = (id: string) => data.has(`${id}:${boardId}`);
  return { deleteCards: on("deleteCards"), manageLists: on("manageLists"), manageLabels: on("manageLabels"), changeLook: on("changeLook") };
}

/** Reads every board and role picked in a form. */
export function readSeats(form: HTMLFormElement): Seat[] {
  const data = new FormData(form);
  return [...data].flatMap(([key, value]) => {
    if (!key.startsWith("role:") || !value) return [];
    const boardId = key.slice("role:".length);
    const switches = data.has(`switches:${boardId}`) ? readSwitches(data, boardId) : undefined;
    return [{ boardId, role: value as Role, switches }];
  });
}

export const readBoardSwitches = (form: HTMLFormElement, boardId: string) => readSwitches(new FormData(form), boardId);

export function SwitchTicks({ board }: { board: SharedBoard }) {
  return (
    <fieldset className="rounded-xl border border-line bg-wash p-4">
      <legend className="sr-only">What editors can do on {board.name}</legend>
      <p className="font-medium">Editors can work on cards. Also let them:</p>
      <input type="hidden" name={`switches:${board.id}`} value="on" />
      <div className="mt-2 space-y-2">
        {SWITCHES.map((item) => (
          <label key={item.id} className="flex cursor-pointer items-start gap-2">
            <input type="checkbox" name={`${item.id}:${board.id}`} defaultChecked={board[item.id]} className="mt-0.5 size-5 shrink-0 accent-accent" />
            <span>
              {item.name}
              {"hint" in item && <span className="block text-sm text-muted">{item.hint}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type SeatProps = {
  board: SharedBoard;
  /** Shown instead of the board's name. */
  label?: string;
  role?: Role;
  /** Whether "No access" can be picked. */
  optional?: boolean;
  /** For requests: a tick box that starts with the role they asked for. */
  asked?: Role;
};

/** Someone's role on one board. The switches show when this would be its first editor. */
export function SeatPicker({ board, label = board.name, role: start, optional, asked }: SeatProps) {
  const [role, setRole] = useState<Role | "">(start ?? (optional || asked ? "" : "viewer"));
  return (
    <div className="space-y-3">
      <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-2">
        <label className="flex min-w-0 cursor-pointer items-center gap-2 wrap-anywhere">
          {asked && (
            <input type="checkbox" checked={!!role} onChange={() => setRole(role ? "" : asked)} className="size-5 shrink-0 accent-accent" />
          )}
          <span>{label}</span>
        </label>
        {(!asked || role) && (
          <select name={`role:${board.id}`} aria-label={`Role: ${label}`} value={role} onChange={(e) => setRole(e.target.value as Role | "")} className={select}>
            {optional && <option value="">No access</option>}
            {ROLES.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        )}
      </div>
      {role === "editor" && !board.hasEditors && <SwitchTicks board={board} />}
    </div>
  );
}

export function AskRole() {
  return (
    <label className="block font-medium">
      I want to be
      <select name="role" className={`${select} mt-1.5 block w-full font-normal`}>
        <option value="viewer">A viewer: look only</option>
        <option value="editor">An editor: look and change cards</option>
      </select>
    </label>
  );
}
