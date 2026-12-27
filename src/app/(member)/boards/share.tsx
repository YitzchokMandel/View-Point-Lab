"use client";

import { Eye, UserMinus, UserPlus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Field, useForm } from "@/components/form";
import { PersonName } from "@/components/person-name";
import type { Person } from "@/lib/sharing";
import { findPersonSchema } from "@/lib/validation";
import { addPersonAction, leaveBoardAction, removeFromBoardAction } from "../people/actions";
import { DeleteButton } from "./forms";

/** For the owner: who can see this board. */
export function ShareBoard({ boardId, viewers }: { boardId: string; viewers: Person[] }) {
  const { errors, busy, message, formProps } = useForm(findPersonSchema, async (data, form) => {
    const { error } = await addPersonAction({ ...data, boardIds: [boardId] });
    if (error !== undefined) return { error };
    form.reset();
    return { success: "Added. This board is on their dashboard now." };
  });
  return (
    <div className="mt-6 space-y-6">
      {viewers.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {viewers.map((viewer) => (
            <li key={viewer.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <PersonName person={viewer} />
              <DeleteButton
                icon={UserMinus}
                label="Remove"
                question={`Stop ${viewer.name} from seeing this board?`}
                remove={() => removeFromBoardAction(viewer.id, { boardId })}
              />
            </li>
          ))}
        </ul>
      )}
      <form {...formProps} className="max-w-md space-y-5">
        <Field
          label="Add someone by username"
          name="username"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          hint="They can look at everything on this board, but can't change it."
          error={errors.username}
        />
        {message}
        <button className="btn" disabled={busy}><UserPlus aria-hidden className="size-5" />{busy ? "Adding…" : "Add"}</button>
      </form>
      <p className="text-muted">See everyone in one place on the <Link href="/people" className="link">People page</Link>.</p>
    </div>
  );
}

/** For a viewer: whose board this is, and a way out. */
export function ViewerNotice({ boardId, boardName, owner }: { boardId: string; boardName: string; owner: Person }) {
  const router = useRouter();
  return (
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sky-soft px-4 py-3 text-sky-dark">
      <p className="flex min-w-0 items-center gap-2">
        <Eye aria-hidden className="size-5 shrink-0" />
        <span className="min-w-0 wrap-anywhere">
          View only, shared by {owner.name}{owner.username && ` (@${owner.username})`}. Click a card to open it.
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
