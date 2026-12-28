"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Field, Notice, useForm } from "@/components/form";
import { LastChanged } from "@/components/last-changed";
import { StickerPicker } from "@/components/picker";
import type { Allowed } from "@/config/roles";
import type { Person } from "@/lib/board-access";
import type { Card } from "@/lib/boards";
import type { Label } from "@/lib/card-details";
import { celebrate, finishes } from "@/lib/fun";
import { cardEditSchema } from "@/lib/validation";
import { deleteCardAction, updateCardAction } from "./actions";
import { CardDialog } from "./card-dialog";
import { Checklist } from "./checklist";
import { Comments, type Me } from "./comments";
import { DeleteButton, SaveOrCancel } from "./forms";
import { ImageUpload } from "./image-upload";
import { CardLabels } from "./labels";
import { CardMembers } from "./members";

type CardWindowProps = {
  card: Card;
  boardId: string;
  lists: { id: string; name: string }[];
  labels: Label[];
  members: Person[];
  me: Me;
  showTimes: boolean;
  allowed: Allowed;
  /** Why it can't be saved any more. The window stays open so nothing typed is lost. */
  stopped?: string;
  onClose: () => void;
};

/** Kept outside the component so it runs once, when the message appears. */
const reveal = (element: HTMLElement | null) => element?.scrollIntoView({ block: "nearest" });

const contents = (form: HTMLFormElement | null) => (form ? JSON.stringify([...new FormData(form)]) : "");

/** Everything about one card. Labels, people, the checklist, the picture and comments save at once; the rest has a Save button. */
export function CardWindow({ card, boardId, lists, labels, members, me, showTimes, allowed, stopped, onClose }: CardWindowProps) {
  const id = useId();
  const router = useRouter();
  // What the form started from. The board may move on while someone types.
  const [opened, setOpened] = useState(card);
  const [clash, setClash] = useState(false);
  const saveAnyway = useRef(false);
  const isNewer = card.version !== opened.version;
  const details = useRef<HTMLFormElement>(null);
  const draft = useRef<HTMLTextAreaElement>(null);
  const saved = useRef("");
  const { errors, busy, message, formProps } = useForm(cardEditSchema, async (data) => {
    const result = await updateCardAction(card.id, saveAnyway.current ? { ...data, version: undefined } : data);
    saveAnyway.current = false;
    if (result.error !== undefined) {
      if (!result.clash) return { error: result.error };
      setClash(true);
      router.refresh(); // Fetches the newer version, ready to load.
      return;
    }
    onClose();
    if (finishes(lists, card.listId, data.listId)) void celebrate();
  });

  useEffect(() => {
    saved.current = contents(details.current);
  }, [opened]);

  function loadNewer() {
    setClash(false);
    setOpened(card);
  }

  // With nothing typed yet, a newer version can simply be shown.
  useEffect(() => {
    if (isNewer && contents(details.current) === saved.current) loadNewer();
  });

  function askToClose() {
    const changed = contents(details.current) !== saved.current || !!draft.current?.value.trim();
    if (!changed || window.confirm("Close without saving your changes?")) onClose();
  }

  const box = (error?: string) =>
    `mt-1.5 block min-h-11 w-full rounded-lg border bg-white px-3 py-2 ${error ? "border-danger" : "border-field"}`;

  return (
    <CardDialog title={card.title} onAsk={askToClose} onClosed={onClose}>
      <div className="mt-5 grid gap-8 md:grid-cols-2">
        <form key={opened.version} {...formProps} ref={details} className="space-y-5">
          {stopped && <Notice tone="error">{stopped}</Notice>}
          <input type="hidden" name="version" value={opened.version} />
          <Field label="Card title" name="title" autoComplete="off" defaultValue={opened.title} error={errors.title} />
          <div>
            <label htmlFor={`${id}-list`} className="font-medium">List</label>
            <select id={`${id}-list`} name="listId" defaultValue={opened.listId} className={box()}>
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
              defaultValue={opened.description ?? ""}
              aria-invalid={!!errors.description}
              aria-describedby={errors.description && `${id}-description-error`}
              className={box(errors.description)}
            />
            {errors.description && (
              <p id={`${id}-description-error`} className="mt-1.5 text-sm font-medium text-danger">{errors.description}</p>
            )}
          </div>
          <div className={showTimes ? "grid gap-4 sm:grid-cols-2" : ""}>
            <Field label="Due date" name="dueDate" type="date" defaultValue={opened.dueDate ?? ""} error={errors.dueDate} />
            {showTimes && (
              <Field label="Time (optional)" name="dueTime" type="time" defaultValue={opened.dueTime ?? ""} error={errors.dueTime} />
            )}
          </div>
          <StickerPicker defaultValue={opened.sticker} />
          {message}
          {clash && !stopped && (
            <div ref={reveal}><Notice tone="error">
              <p>{card.changedBy ?? "Someone"} changed this card while you had it open. Nothing has been saved yet.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className="btn-quiet" disabled={!isNewer} onClick={loadNewer}>Load the newer version</button>
                <button className="btn-quiet" disabled={busy} onClick={() => (saveAnyway.current = true)}>Save mine anyway</button>
              </div>
            </Notice></div>
          )}
          {!stopped && !clash && <SaveOrCancel busy={busy} onCancel={askToClose} />}
          <LastChanged by={card.changedBy} at={card.changedAt} />
        </form>
        <div className="space-y-8 border-line max-md:border-t max-md:pt-6 md:border-l md:pl-8">
          {!stopped && <CardMembers card={card} members={members} />}
          {!stopped && <CardLabels card={card} boardId={boardId} labels={labels} canManage={allowed.manageLabels} />}
          {!stopped && <Checklist card={card} />}
          {!stopped && <ImageUpload target={`card=${card.id}`} imageId={card.imageId} />}
          {/* Stays when stopped, so a half-written comment can be copied. */}
          <Comments card={card} write={{ me, draft, stopped: !!stopped }} />
          {!stopped && allowed.deleteCards && (
            <DeleteButton
              label="Delete card"
              question={`Delete "${card.title}"? This can't be undone.`}
              remove={() => deleteCardAction(card.id)}
              onDeleted={onClose}
            />
          )}
        </div>
      </div>
    </CardDialog>
  );
}
