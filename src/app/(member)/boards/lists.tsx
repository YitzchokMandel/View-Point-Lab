"use client";

import { Check, Lightbulb, Pencil, Plus, X } from "lucide-react";
import Image from "next/image";
import { startTransition, useId, useOptimistic, useState } from "react";
import { Field, Notice, useForm } from "@/components/form";
import { LookIcon, SHADES, shadesAt } from "@/components/look";
import { ColorPicker, IconPicker, StickerPicker } from "@/components/picker";
import { STICKERS } from "@/config/looks";
import type { ListWithCards } from "@/lib/boards";
import { celebrate, getProgress, isDoneList, playSound } from "@/lib/fun";
import { cardEditSchema, cardSchema, listSchema } from "@/lib/validation";
import {
  createCardAction,
  createListAction,
  deleteCardAction,
  deleteListAction,
  moveCardAction,
  updateListAction,
  updateCardAction,
} from "./actions";
import { DeleteButton } from "./forms";
import { ImageUpload } from "./image-upload";

type Card = ListWithCards["cards"][number];
type ListName = { id: string; name: string };

type Drop = { listId: string; beforeId: string | null };

/** The lists as they will look after the move, so the card doesn't jump back while it saves. */
function withMove(lists: ListWithCards[], { cardId, listId, beforeId }: Drop & { cardId: string }) {
  const moving = lists.flatMap((l) => l.cards).find((c) => c.id === cardId);
  if (!moving || !lists.some((l) => l.id === listId)) return lists;
  return lists.map((l) => {
    const cards = l.cards.filter((c) => c.id !== cardId);
    if (l.id === listId) {
      const at = cards.findIndex((c) => c.id === beforeId);
      cards.splice(at === -1 ? cards.length : at, 0, { ...moving, listId });
    }
    return { ...l, cards };
  });
}

/** True when a card goes from an unfinished list into a finished one. */
function finishes(lists: ListName[], fromId: string, toId: string) {
  const isDone = (id: string) => lists.some((l) => l.id === id && isDoneList(l.name));
  return isDone(toId) && !isDone(fromId);
}

/** Which card the pointer is above. Null means the end of the list. */
function cardBelow(section: HTMLElement, y: number, draggedId: string) {
  for (const item of section.querySelectorAll<HTMLElement>("[data-card]")) {
    if (item.dataset.card === draggedId) continue;
    const box = item.getBoundingClientRect();
    if (y < box.top + box.height / 2) return item.dataset.card ?? null;
  }
  return null;
}

export function Lists({ boardId, lists: saved }: { boardId: string; lists: ListWithCards[] }) {
  const [lists, showMove] = useOptimistic(saved, withMove);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [error, setError] = useState("");
  const names = lists.map(({ id, name }) => ({ id, name }));

  function stopDragging() {
    setDraggedId(null);
    setDrop(null);
  }

  function dragOver(event: React.DragEvent<HTMLElement>, listId: string) {
    if (!draggedId) return; // Something else, like a file.
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const beforeId = cardBelow(event.currentTarget, event.clientY, draggedId);
    if (drop?.listId !== listId || drop.beforeId !== beforeId) setDrop({ listId, beforeId });
  }

  function move(cardId: string, to: Drop) {
    const from = lists.find((l) => l.cards.some((c) => c.id === cardId));
    const next = from?.cards[from.cards.findIndex((c) => c.id === cardId) + 1]?.id ?? null;
    if (!from || (from.id === to.listId && next === to.beforeId)) return; // Dropped where it already was.
    const finished = finishes(lists, from.id, to.listId);
    setError("");
    startTransition(async () => {
      showMove({ cardId, ...to });
      let problem: string | undefined;
      try {
        problem = (await moveCardAction(cardId, to)).error;
      } catch {
        problem = "We couldn't connect, so the card wasn't moved. Check your internet and try again.";
      }
      if (problem) startTransition(() => setError(problem));
      else if (finished) void celebrate();
    });
  }

  return (
    <>
      {error && <div className="mt-6"><Notice tone="error">{error}</Notice></div>}
      <Progress lists={lists} />
      <div className="mt-6 flex items-start gap-4 overflow-x-auto p-1 pb-4">
        {lists.map((list, i) => {
          const target = drop?.listId === list.id ? drop : null;
          return (
            <section
              key={list.id}
              aria-label={list.name}
              className={`panel w-72 shrink-0 space-y-4 border-t-6 bg-wash p-4 ${shadesAt(i).top} ${target ? "ring-2 ring-accent" : ""}`}
              // Both are needed: the drop marker can shift the page under the pointer,
              // and a quick release right after that would otherwise be ignored.
              onDragEnter={(event) => dragOver(event, list.id)}
              onDragOver={(event) => dragOver(event, list.id)}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDrop(null);
              }}
              onDrop={(event) => {
                if (!draggedId) return;
                event.preventDefault();
                move(draggedId, { listId: list.id, beforeId: cardBelow(event.currentTarget, event.clientY, draggedId) });
                stopDragging();
              }}
            >
              <ListHeading list={list} badge={shadesAt(i).soft} />
              {(list.cards.length > 0 || target) && (
                <ul className="space-y-2">
                  {list.cards.map((card) => (
                    <CardItem
                      key={card.id}
                      card={card}
                      lists={names}
                      dragged={card.id === draggedId}
                      dropHere={target?.beforeId === card.id}
                      onDragStart={() => setDraggedId(card.id)}
                      onDragEnd={stopDragging}
                    />
                  ))}
                  {target?.beforeId === null && <li aria-hidden className="h-1 rounded-full bg-accent" />}
                </ul>
              )}
              <AddCardForm listId={list.id} />
            </section>
          );
        })}
        <AddListForm boardId={boardId} />
      </div>
    </>
  );
}

function Progress({ lists }: { lists: ListWithCards[] }) {
  const progress = getProgress(lists);
  if (!progress) {
    if (lists.some((l) => isDoneList(l.name))) return null;
    return (
      <p className="mt-6 flex items-center gap-2 rounded-xl bg-amber-soft px-4 py-3 text-amber-dark">
        <Lightbulb aria-hidden className="size-5 shrink-0" />
        Tip: add a list called Done. Moving cards there tracks your progress and sets off confetti.
      </p>
    );
  }
  const { done, total, message } = progress;
  return (
    <div className="panel mt-6 p-4">
      <div className="flex flex-wrap justify-between gap-x-4 font-medium">
        <span>{message}</span>
        <span className="text-muted">{done} of {total} done</span>
      </div>
      <div
        role="progressbar"
        aria-label="Cards done"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        className="mt-2 h-3 overflow-hidden rounded-full bg-wash"
      >
        <div className="h-full rounded-full bg-green motion-safe:transition-[width] motion-safe:duration-500" style={{ width: `${(done / total) * 100}%` }} />
      </div>
    </div>
  );
}

function ListHeading({ list, badge }: { list: ListWithCards; badge: string }) {
  const [editing, setEditing] = useState(false);
  const { errors, busy, message, formProps } = useForm(listSchema, async (data) => {
    const { error } = await updateListAction(list.id, data);
    if (error !== undefined) return { error };
    setEditing(false);
  });
  if (!editing) {
    return (
      <div className="flex items-center gap-3">
        <span className={`rounded-lg p-2 ${badge}`}>
          <LookIcon id={list.icon ?? (isDoneList(list.name) ? "check" : "todo")} />
        </span>
        <h2 className="min-w-0 flex-1 text-lg wrap-anywhere">{list.name}</h2>
        <button type="button" className="icon-btn" title="Edit list" aria-label={`Edit list ${list.name}`} onClick={() => setEditing(true)}>
          <Pencil aria-hidden className="size-4" />
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <form {...formProps} className="space-y-3">
        <Field label="List name" name="name" autoComplete="off" autoFocus defaultValue={list.name} error={errors.name} />
        <IconPicker defaultValue={list.icon} />
        {message}
        <SaveOrCancel busy={busy} onCancel={() => setEditing(false)} />
      </form>
      <DeleteButton
        label="Delete list"
        question={`Delete "${list.name}" and all its cards? This can't be undone.`}
        remove={() => deleteListAction(list.id)}
      />
    </div>
  );
}

type CardItemProps = {
  card: Card;
  lists: ListName[];
  dragged: boolean;
  /** Shows a line above this card: the dragged one would land there. */
  dropHere: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
};

function CardItem({ card, lists, dragged, dropHere, onDragStart, onDragEnd }: CardItemProps) {
  const [editing, setEditing] = useState(false);
  const selectId = useId();
  const { errors, busy, message, formProps } = useForm(cardEditSchema, async (data) => {
    const { error } = await updateCardAction(card.id, data);
    if (error !== undefined) return { error };
    setEditing(false);
    if (finishes(lists, card.listId, data.listId)) void celebrate();
  });
  const sticker = STICKERS.find((s) => s.id === card.sticker);
  if (!editing) {
    return (
      <li
        data-card={card.id}
        draggable
        onDragStart={(event) => {
          event.dataTransfer.effectAllowed = "move";
          // Not plain text, so a stray drop can't type the ID into a text box.
          event.dataTransfer.setData("application/x-tralo-card", card.id);
          onDragStart();
        }}
        onDragEnd={onDragEnd}
        className={`pop-in relative cursor-grab rounded-xl border border-line bg-white p-3 shadow-soft motion-safe:transition ${card.color ? `border-l-6 ${SHADES[card.color]?.left ?? ""}` : ""} ${dragged ? "opacity-50 motion-safe:rotate-3" : ""}`}
      >
        {dropHere && <span aria-hidden className="absolute inset-x-0 -top-2 h-1 rounded-full bg-accent" />}
        {card.imageId && (
          <span className="relative mb-3 block h-32 overflow-hidden rounded-lg">
            {/* Not draggable itself, so dragging it drags the card. */}
            <Image src={`/api/images/${card.imageId}`} alt="" fill sizes="16rem" unoptimized draggable={false} className="object-cover" />
          </span>
        )}
        <div className="flex items-start gap-2">
          {sticker && <span role="img" aria-label={sticker.name} className="text-xl leading-7">{sticker.emoji}</span>}
          <span className="min-w-0 flex-1 self-center wrap-anywhere">{card.title}</span>
          <button type="button" className="icon-btn" title="Edit card" aria-label={`Edit card ${card.title}`} onClick={() => setEditing(true)}>
            <Pencil aria-hidden className="size-4" />
          </button>
        </div>
      </li>
    );
  }
  return (
    <li data-card={card.id} className="relative space-y-4 rounded-xl border border-line bg-white p-3 shadow-soft">
      {dropHere && <span aria-hidden className="absolute inset-x-0 -top-2 h-1 rounded-full bg-accent" />}
      <form {...formProps} className="space-y-3">
        <Field label="Card title" name="title" autoComplete="off" autoFocus defaultValue={card.title} error={errors.title} />
        <div>
          <label htmlFor={selectId} className="font-medium">List</label>
          <select
            id={selectId}
            name="listId"
            defaultValue={card.listId}
            className="mt-1.5 block min-h-11 w-full rounded-lg border border-field bg-white px-3 py-2"
          >
            {lists.map((list) => (
              <option key={list.id} value={list.id}>{list.name}</option>
            ))}
          </select>
        </div>
        <StickerPicker defaultValue={card.sticker} />
        <ColorPicker defaultValue={card.color} />
        {message}
        <SaveOrCancel busy={busy} onCancel={() => setEditing(false)} />
      </form>
      <ImageUpload target={`card=${card.id}`} imageId={card.imageId} />
      <DeleteButton
        label="Delete card"
        question={`Delete "${card.title}"? This can't be undone.`}
        remove={() => deleteCardAction(card.id)}
      />
    </li>
  );
}

function SaveOrCancel({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  return (
    <div className="flex gap-2">
      <button className="btn" disabled={busy}><Check aria-hidden className="size-5" />{busy ? "Saving…" : "Save"}</button>
      <button type="button" className="btn-quiet" disabled={busy} onClick={onCancel}><X aria-hidden className="size-5" />Cancel</button>
    </div>
  );
}

function AddCardForm({ listId }: { listId: string }) {
  const { errors, busy, message, formProps } = useForm(cardSchema, async (data, form) => {
    const { error } = await createCardAction(listId, data);
    if (error !== undefined) return { error };
    form.reset();
    playSound("add");
  });
  return (
    <form {...formProps} className="space-y-3">
      <Field label="New card" name="title" autoComplete="off" error={errors.title} />
      {message}
      <button className="btn-quiet" disabled={busy}><Plus aria-hidden className="size-5" />{busy ? "Adding…" : "Add card"}</button>
    </form>
  );
}

function AddListForm({ boardId }: { boardId: string }) {
  const { errors, busy, message, formProps } = useForm(listSchema, async (data, form) => {
    const { error } = await createListAction(boardId, data);
    if (error !== undefined) return { error };
    form.reset();
    playSound("add");
  });
  return (
    <form {...formProps} className="w-72 shrink-0 space-y-3 rounded-2xl border-2 border-dashed border-field p-4">
      <Field label="New list" name="name" autoComplete="off" placeholder="To do" error={errors.name} />
      {message}
      <button className="btn" disabled={busy}><Plus aria-hidden className="size-5" />{busy ? "Adding…" : "Add list"}</button>
    </form>
  );
}
