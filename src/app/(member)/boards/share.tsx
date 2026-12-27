"use client";

import { Check, Eye, Pencil, UserMinus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { z } from "zod";
import { Field, useForm } from "@/components/form";
import { PersonName } from "@/components/person-name";
import { readBoardSwitches, readSeats, SeatPicker, type SharedBoard, SwitchTicks } from "@/components/role-picker";
import type { Role } from "@/config/roles";
import type { Person } from "@/lib/board-access";
import { findPersonSchema } from "@/lib/validation";
import { addPersonAction, leaveBoardAction, removeFromBoardAction, setRoleAction, setSwitchesAction } from "../people/actions";
import { DeleteButton } from "./forms";

type Member = Person & { role: Role };

function MemberRow({ board, member }: { board: SharedBoard; member: Member }) {
  const { busy, message, formProps } = useForm(z.object({}), async (_, form) => {
    const { error } = await setRoleAction(member.id, readSeats(form)[0]);
    return error !== undefined ? { error } : { success: "Saved." };
  });
  return (
    <li className="space-y-3 py-4">
      <PersonName person={member} />
      <form {...formProps} id={`role-${member.id}`} className="space-y-3">
        <SeatPicker key={member.role} board={board} label="Role" role={member.role} />
        {message}
      </form>
      <div className="flex flex-wrap items-start gap-2">
        <button className="btn-quiet" form={`role-${member.id}`} disabled={busy}><Check aria-hidden className="size-5" />{busy ? "Saving…" : "Save role"}</button>
        <DeleteButton
          icon={UserMinus}
          label="Remove"
          question={`Stop ${member.name} from seeing this board?`}
          remove={() => removeFromBoardAction(member.id, { boardId: board.id })}
        />
      </div>
    </li>
  );
}

function SwitchesForm({ board }: { board: SharedBoard }) {
  const { busy, message, formProps } = useForm(z.object({}), async (_, form) => {
    const { error } = await setSwitchesAction(board.id, readBoardSwitches(form, board.id));
    return error !== undefined ? { error } : { success: "Saved. It applies to every editor on this board." };
  });
  return (
    <form {...formProps} className="max-w-md space-y-4">
      <SwitchTicks board={board} />
      {message}
      <button className="btn-quiet" disabled={busy}><Check aria-hidden className="size-5" />{busy ? "Saving…" : "Save what editors can do"}</button>
    </form>
  );
}

/** For the owner: who is on this board, and what they can do. */
export function ShareBoard({ board, people }: { board: SharedBoard; people: Member[] }) {
  const [round, setRound] = useState(0);
  const { errors, busy, message, formProps } = useForm(findPersonSchema, async (data, form) => {
    const { error } = await addPersonAction({ ...data, boards: readSeats(form) });
    if (error !== undefined) return { error };
    form.reset();
    setRound(round + 1);
    return { success: "Added. This board is on their dashboard now." };
  });
  return (
    <div className="mt-6 space-y-6">
      {people.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {people.map((member) => <MemberRow key={member.id} board={board} member={member} />)}
        </ul>
      )}
      {board.hasEditors && <SwitchesForm board={board} />}
      <form {...formProps} className="max-w-md space-y-5">
        <Field
          label="Add someone by username"
          name="username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint="Viewers can only look. Editors can also change cards."
          error={errors.username}
        />
        <SeatPicker key={round} board={board} label="Role" />
        {message}
        <button className="btn" disabled={busy}><UserPlus aria-hidden className="size-5" />{busy ? "Adding…" : "Add"}</button>
      </form>
      <p className="text-muted">See everyone in one place on the <Link href="/people" className="link">People page</Link>.</p>
    </div>
  );
}

/** For a viewer or editor: whose board this is, and a way out. */
export function MemberNotice({ boardId, boardName, owner, role }: { boardId: string; boardName: string; owner: Person; role: Role }) {
  const router = useRouter();
  const Picture = role === "editor" ? Pencil : Eye;
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sky-soft px-4 py-3 text-sky-dark">
      <p className="flex min-w-0 items-center gap-2">
        <Picture aria-hidden className="size-5 shrink-0" />
        <span className="min-w-0 wrap-anywhere">
          {role === "editor" ? "You can edit" : "View only"}, shared by {owner.name}{owner.username && ` (@${owner.username})`}. Click a card to open it.
        </span>
      </p>
      <DeleteButton
        icon={UserMinus}
        label="Leave board"
        question={`Leave "${boardName}"? You won't see it again unless ${owner.name} adds you.`}
        remove={() => leaveBoardAction(boardId)}
        onDeleted={() => router.replace("/dashboard")}
      />
    </div>
  );
}
