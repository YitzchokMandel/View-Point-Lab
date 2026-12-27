"use client";

import { startTransition, useId, useOptimistic, useState } from "react";
import { Field, Notice, useForm } from "@/components/form";
import type { ListWithCards } from "@/lib/boards";
import { cardEditSchema, cardSchema, listSchema } from "@/lib/validation";
import {
  createCardAction,
  createListAction,
  deleteCardAction,
  deleteListAction,
  moveCardAction,
  renameListAction,
  updateCardAction,
} from "./actions";
import { DeleteButton } from "./forms";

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
    if (from?.id === to.listId && next === to.beforeId) return; // Dropped where it already was.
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
    });
  }

  return (
    <>
      {error && <div className="mt-6"><Notice tone="error">{error}</Notice></div>}
      <div className="mt-8 flex items-start gap-4 overflow-x-auto p-1 pb-4">
        {lists.map((list) => {
          const target = drop?.listId === list.id ? drop : null;
          return (
            <section
              key={list.id}
              aria-label={list.name}
              className={`w-72 shrink-0 space-y-4 rounded-lg border bg-wash p-4 ${target ? "border-accent" : "border-line"}`}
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
              <ListHeading list={list} />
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

function ListHeading({ list }: { list: ListWithCards }) {
  const [editing, setEditing] = useState(false);
  const { errors, busy, message, formProps } = useForm(listSchema, async (data) => {
    const { error } = await renameListAction(list.id, data);
    if (error !== undefined) return { error };
    setEditing(false);
  });
  if (!editing) {
    return (
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg wrap-anywhere">{list.name}</h2>
        <button type="button" className="link text-sm" aria-label={`Edit list ${list.name}`} onClick={() => setEditing(true)}>
          Edit
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <form {...formProps} className="space-y-3">
        <Field label="List name" name="name" autoComplete="off" autoFocus defaultValue={list.name} error={errors.name} />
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
  });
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
        className={`relative flex cursor-grab items-start justify-between gap-3 rounded-lg border border-line bg-white p-3 ${dragged ? "opacity-50" : ""}`}
      >
        {dropHere && <span aria-hidden className="absolute inset-x-0 -top-2 h-1 rounded-full bg-accent" />}
        <span className="wrap-anywhere">{card.title}</span>
        <button type="button" className="link text-sm" aria-label={`Edit card ${card.title}`} onClick={() => setEditing(true)}>
          Edit
        </button>
      </li>
    );
  }
  return (
    <li data-card={card.id} className="relative space-y-3 rounded-lg border border-line bg-white p-3">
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
        {message}
        <SaveOrCancel busy={busy} onCancel={() => setEditing(false)} />
      </form>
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
      <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save"}</button>
      <button type="button" className="btn-quiet" disabled={busy} onClick={onCancel}>Cancel</button>
    </div>
  );
}

function AddCardForm({ listId }: { listId: string }) {
  const { errors, busy, message, formProps } = useForm(cardSchema, async (data, form) => {
    const { error } = await createCardAction(listId, data);
    if (error !== undefined) return { error };
    form.reset();
  });
  return (
    <form {...formProps} className="space-y-3">
      <Field label="New card" name="title" autoComplete="off" error={errors.title} />
      {message}
      <button className="btn-quiet" disabled={busy}>{busy ? "Adding…" : "Add card"}</button>
    </form>
  );
}

function AddListForm({ boardId }: { boardId: string }) {
  const { errors, busy, message, formProps } = useForm(listSchema, async (data, form) => {
    const { error } = await createListAction(boardId, data);
    if (error !== undefined) return { error };
    form.reset();
  });
  return (
    <form {...formProps} className="w-72 shrink-0 space-y-3 rounded-lg border border-dashed border-field p-4">
      <Field label="New list" name="name" autoComplete="off" placeholder="To do" error={errors.name} />
      {message}
      <button className="btn" disabled={busy}>{busy ? "Adding…" : "Add list"}</button>
    </form>
  );
}
