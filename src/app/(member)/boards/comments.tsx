"use client";

import { MessageSquare, Trash2 } from "lucide-react";
import { useId } from "react";
import { useForm } from "@/components/form";
import { ago } from "@/components/last-changed";
import { useNow } from "@/components/use-now";
import type { Card } from "@/lib/boards";
import { playSound } from "@/lib/fun";
import { commentSchema } from "@/lib/validation";
import { addCommentAction, deleteCommentAction } from "./actions";
import { useRun } from "./use-run";

/** The logged-in person. */
export type Me = { id: string; isOwner: boolean };

type Draft = React.RefObject<HTMLTextAreaElement | null>;
type CommentsProps = {
  card: Card;
  /** Left out for people who can only look. Stopped means they no longer can write, but may have a draft. */
  write?: { me: Me; draft: Draft; stopped: boolean };
};

/** A card's comments, oldest first. */
export function Comments({ card, write }: CommentsProps) {
  const now = useNow();
  const { run, busy, message } = useRun();
  const canDelete = (author: string | null) => !!write && !write.stopped && (write.me.isOwner || author === write.me.id);

  function remove(id: string) {
    if (!busy && window.confirm("Delete this comment? This can't be undone.")) run(() => deleteCommentAction(id));
  }

  return (
    <section aria-label="Comments" className="space-y-3">
      <h3 className="font-medium">Comments</h3>
      {card.comments.length > 0 && (
        <ul className="space-y-3">
          {card.comments.map((c) => (
            <li key={c.id} className="flex items-start gap-2 rounded-xl bg-wash p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-muted wrap-anywhere">
                  <span className="font-medium text-ink">{c.author ?? "Deleted account"}</span>
                  {now && <>, <time dateTime={c.createdAt.toISOString()} title={c.createdAt.toLocaleString("en")}>{ago(c.createdAt, now)}</time></>}
                </p>
                <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{c.text}</p>
              </div>
              {canDelete(c.userId) && (
                <button type="button" className="icon-btn" title="Delete comment" aria-label={`Delete comment by ${c.author ?? "a deleted account"}`} onClick={() => remove(c.id)}>
                  <Trash2 aria-hidden className="size-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {message}
      {write && <AddCommentForm cardId={card.id} draft={write.draft} stopped={write.stopped} />}
    </section>
  );
}

function AddCommentForm({ cardId, draft, stopped }: { cardId: string; draft: Draft; stopped: boolean }) {
  const id = useId();
  const { errors, busy, message, formProps } = useForm(commentSchema, async (data, form) => {
    const { error } = await addCommentAction(cardId, data);
    if (error !== undefined) return { error };
    form.reset();
    playSound("add");
  });
  return (
    <form {...formProps} className="space-y-3">
      <div>
        <label htmlFor={id} className="font-medium">New comment</label>
        <textarea
          ref={draft}
          id={id}
          name="text"
          rows={3}
          readOnly={busy || stopped}
          aria-invalid={!!errors.text}
          aria-describedby={errors.text && `${id}-error`}
          className={`mt-1.5 block min-h-11 w-full rounded-lg border bg-white px-3 py-2 ${errors.text ? "border-danger" : "border-field"}`}
        />
        {errors.text && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-danger">{errors.text}</p>}
      </div>
      {message}
      {!stopped && (
        <button className="btn-quiet" disabled={busy}><MessageSquare aria-hidden className="size-5" />{busy ? "Adding…" : "Add comment"}</button>
      )}
    </form>
  );
}
