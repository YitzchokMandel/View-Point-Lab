"use client";

import { Ban, Check, Send, UserCheck, UserMinus, UserPlus, X } from "lucide-react";
import { useState } from "react";
import { z } from "zod";
import { Field, useForm } from "@/components/form";
import { PersonName } from "@/components/person-name";
import { AskRole, readSeats, SeatPicker, type SharedBoard } from "@/components/role-picker";
import type { Role } from "@/config/roles";
import type { Person } from "@/lib/board-access";
import { askSchema, findPersonSchema } from "@/lib/validation";
import { DeleteButton } from "../boards/forms";
import { useRun } from "../boards/use-run";
import {
  addPersonAction,
  approveAction,
  askForAccessAction,
  blockAction,
  declineAction,
  dropRequestAction,
  removePersonAction,
  setBoardsAction,
  unblockAction,
} from "./actions";

const NO_BOARDS = "Create a board first, then you can share it.";
/** The boards are read from the form itself, because there can be several. */
const boardsOnly = z.object({});

type SeatsProps = { boards: SharedBoard[]; roles?: Record<string, Role>; asked?: Role };

function Seats({ boards, roles = {}, asked }: SeatsProps) {
  return (
    <fieldset>
      <legend className="font-medium">Boards</legend>
      <div className="mt-2 space-y-2">
        {boards.map((board) => <SeatPicker key={board.id} board={board} role={roles[board.id]} optional={!asked} asked={asked} />)}
      </div>
    </fieldset>
  );
}

const usernameProps = { name: "username", autoComplete: "off", autoCapitalize: "none", spellCheck: false };

export function AddPersonForm({ boards }: { boards: SharedBoard[] }) {
  const [round, setRound] = useState(0);
  const { errors, busy, message, formProps } = useForm(findPersonSchema, async (data, form) => {
    const { error } = await addPersonAction({ ...data, boards: readSeats(form) });
    if (error !== undefined) return { error };
    form.reset();
    setRound(round + 1);
    return { success: "Added. The boards are on their dashboard now." };
  });
  if (boards.length === 0) return <p className="text-muted">{NO_BOARDS}</p>;
  return (
    <form {...formProps} className="space-y-5">
      <Field {...usernameProps} label="Their username" hint="Viewers can only look. Editors can also change cards." error={errors.username} />
      <Seats key={round} boards={boards} />
      {message}
      <button className="btn" disabled={busy}><UserPlus aria-hidden className="size-5" />{busy ? "Adding…" : "Add person"}</button>
    </form>
  );
}

export function AskForm() {
  const { errors, busy, message, formProps } = useForm(askSchema, async (data, form) => {
    const { error } = await askForAccessAction(data);
    if (error !== undefined) return { error };
    form.reset();
    return { success: "Sent. They choose the boards and your role." };
  });
  return (
    <form {...formProps} className="space-y-5">
      <Field {...usernameProps} label="Board owner's username" error={errors.username} />
      <AskRole />
      <Field label="Message (optional)" name="message" autoComplete="off" placeholder="Hi, it's Sam from work" error={errors.message} />
      {message}
      <button className="btn" disabled={busy}><Send aria-hidden className="size-5" />{busy ? "Sending…" : "Ask for access"}</button>
    </form>
  );
}

function BlockButton({ person }: { person: Person }) {
  return (
    <DeleteButton
      icon={Ban}
      label="Block"
      question={`Block ${person.name}? This ends all sharing between you, and they can't ask again unless you unblock them.`}
      remove={() => blockAction(person.id)}
    />
  );
}

export function WaitingRequest({ person, note, role, boards }: { person: Person; note: string | null; role: Role; boards: SharedBoard[] }) {
  const { run, busy: declining, message: problem } = useRun();
  const { busy, message, formProps } = useForm(boardsOnly, async (_, form) => {
    const { error } = await approveAction(person.id, { boards: readSeats(form) });
    if (error !== undefined) return { error };
  });
  return (
    <li className="space-y-4 py-5">
      <div>
        <PersonName person={person} />
        <p className="mt-1">Asks to be {role === "editor" ? "an editor" : "a viewer"}. Tick the boards you want to share.</p>
        {note && <p className="mt-1 text-muted wrap-anywhere">“{note}”</p>}
      </div>
      <form {...formProps} id={`approve-${person.id}`} className="space-y-4">
        {boards.length > 0 ? <Seats boards={boards} asked={role} /> : <p className="text-muted">{NO_BOARDS}</p>}
        {message}
      </form>
      {problem}
      <div className="flex flex-wrap items-start gap-2">
        {boards.length > 0 && (
          <button className="btn" form={`approve-${person.id}`} disabled={busy}>
            <Check aria-hidden className="size-5" />{busy ? "Approving…" : "Approve"}
          </button>
        )}
        <button type="button" className="btn-quiet" disabled={declining} onClick={() => run(() => declineAction(person.id))}>
          <X aria-hidden className="size-5" />Decline
        </button>
        <BlockButton person={person} />
      </div>
    </li>
  );
}

export function Viewer({ person, roles, boards }: { person: Person; roles: Record<string, Role>; boards: SharedBoard[] }) {
  const { busy, message, formProps } = useForm(boardsOnly, async (_, form) => {
    const picked = readSeats(form);
    if (picked.length === 0) return { error: "Choose at least one board, or use Remove to end their access." };
    const { error } = await setBoardsAction(person.id, { boards: picked });
    return error !== undefined ? { error } : { success: "Saved." };
  });
  return (
    <li className="space-y-4 py-5">
      <PersonName person={person} />
      <form {...formProps} id={`boards-${person.id}`} className="space-y-4">
        {/* The key redraws the choices if access changes elsewhere, such as when they leave a board. */}
        <Seats key={JSON.stringify(roles)} boards={boards} roles={roles} />
        {message}
      </form>
      <div className="flex flex-wrap items-start gap-2">
        <button className="btn" form={`boards-${person.id}`} disabled={busy}>
          <UserCheck aria-hidden className="size-5" />{busy ? "Saving…" : "Save boards"}
        </button>
        <DeleteButton
          icon={UserMinus}
          label="Remove"
          question={`Stop ${person.name} from seeing all your boards?`}
          remove={() => removePersonAction(person.id)}
        />
        <BlockButton person={person} />
      </div>
    </li>
  );
}

export function MyRequest({ person, status, role }: { person: Person; status: "waiting" | "declined"; role: Role }) {
  const { run, busy, message } = useRun();
  const isWaiting = status === "waiting";
  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PersonName person={person} />
        <span className="flex items-center gap-3">
          <span className={`rounded-md px-2 py-0.5 text-sm font-medium ${isWaiting ? "bg-amber-soft text-amber-dark" : "bg-coral-soft text-coral-dark"}`}>
            {role === "editor" ? "Editor" : "Viewer"}: {isWaiting ? "waiting" : "declined"}
          </span>
          <button type="button" className="btn-quiet" disabled={busy} onClick={() => run(() => dropRequestAction(person.id))}>
            {isWaiting ? "Cancel request" : "Clear"}
          </button>
        </span>
      </div>
      {!isWaiting && <p className="text-sm text-muted">You can ask again with the form above.</p>}
      {message}
    </li>
  );
}

export function BlockedPerson({ person }: { person: Person }) {
  const { run, busy, message } = useRun();
  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <PersonName person={person} />
        <button type="button" className="btn-quiet" disabled={busy} onClick={() => run(() => unblockAction(person.id))}>Unblock</button>
      </div>
      {message}
    </li>
  );
}
