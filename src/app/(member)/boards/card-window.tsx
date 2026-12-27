"use client";

import { useEffect, useId, useRef } from "react";
import { Field, useForm } from "@/components/form";
import { StickerPicker } from "@/components/picker";
import type { Card } from "@/lib/boards";
import type { Label } from "@/lib/card-details";
import { celebrate, finishes } from "@/lib/fun";
import { cardEditSchema } from "@/lib/validation";
import { deleteCardAction, updateCardAction } from "./actions";
import { CardDialog } from "./card-dialog";
import { Checklist } from "./checklist";
import { DeleteButton, SaveOrCancel } from "./forms";
import { ImageUpload } from "./image-upload";
import { CardLabels } from "./labels";

type CardWindowProps = {
  card: Card;
  boardId: string;
  lists: { id: string; name: string }[];
  labels: Label[];
  showTimes: boolean;
  onClose: () => void;
};

const contents = (form: HTMLFormElement | null) => (form ? JSON.stringify([...new FormData(form)]) : "");

/** Everything about one card. Labels, the checklist and the picture save at once; the rest has a Save button. */
export function CardWindow({ card, boardId, lists, labels, showTimes, onClose }: CardWindowProps) {
  const id = useId();
  const details = useRef<HTMLFormElement>(null);
  const saved = useRef("");
  const { errors, busy, message, formProps } = useForm(cardEditSchema, async (data) => {
    const { error } = await updateCardAction(card.id, data);
    if (error !== undefined) return { error };
    onClose();
    if (finishes(lists, card.listId, data.listId)) void celebrate();
  });

  useEffect(() => {
    saved.current = contents(details.current);
  }, []);

  function askToClose() {
    const changed = contents(details.current) !== saved.current;
    if (!changed || window.confirm("Close without saving your changes?")) onClose();
  }

  const box = (error?: string) =>
    `mt-1.5 block min-h-11 w-full rounded-lg border bg-white px-3 py-2 ${error ? "border-danger" : "border-field"}`;

  return (
    <CardDialog title={card.title} onAsk={askToClose} onClosed={onClose}>
      <div className="mt-5 grid gap-8 md:grid-cols-2">
        <form {...formProps} ref={details} className="space-y-5">
          <Field label="Card title" name="title" autoComplete="off" defaultValue={card.title} error={errors.title} />
          <div>
            <label htmlFor={`${id}-list`} className="font-medium">List</label>
            <select id={`${id}-list`} name="listId" defaultValue={card.listId} className={box()}>
              {lists.map((list) => (
                <option key={list.id} value={list.id}>{list.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor={`${id}-description`} className="font-medium">Description</label>
            <textarea
              id={`${id}-description`}
              name="description"
              rows={6}
              defaultValue={card.description ?? ""}
              aria-invalid={!!errors.description}
              aria-describedby={errors.description && `${id}-description-error`}
              className={box(errors.description)}
            />
            {errors.description && (
              <p id={`${id}-description-error`} className="mt-1.5 text-sm font-medium text-danger">{errors.description}</p>
            )}
          </div>
          <div className={showTimes ? "grid gap-4 sm:grid-cols-2" : ""}>
            <Field label="Due date" name="dueDate" type="date" defaultValue={card.dueDate ?? ""} error={errors.dueDate} />
            {showTimes && (
              <Field label="Time (optional)" name="dueTime" type="time" defaultValue={card.dueTime ?? ""} error={errors.dueTime} />
            )}
          </div>
          <StickerPicker defaultValue={card.sticker} />
          {message}
          <SaveOrCancel busy={busy} onCancel={askToClose} />
        </form>
        <div className="space-y-8 border-line max-md:border-t max-md:pt-6 md:border-l md:pl-8">
          <CardLabels card={card} boardId={boardId} labels={labels} />
          <Checklist card={card} />
          <ImageUpload target={`card=${card.id}`} imageId={card.imageId} />
          <DeleteButton
            label="Delete card"
            question={`Delete "${card.title}"? This can't be undone.`}
            remove={() => deleteCardAction(card.id)}
            onDeleted={onClose}
          />
        </div>
      </div>
    </CardDialog>
  );
}
