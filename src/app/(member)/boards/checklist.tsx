"use client";

import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from "lucide-react";
import { useOptimistic, useState } from "react";
import { Field, useForm } from "@/components/form";
import type { Card } from "@/lib/boards";
import { celebrate, playSound } from "@/lib/fun";
import { itemSchema } from "@/lib/validation";
import { addItemAction, deleteItemAction, moveItemAction, updateItemAction } from "./actions";
import { SaveOrCancel } from "./forms";
import { useRun } from "./use-run";

type Item = Card["checklist"][number];

export function Checklist({ card }: { card: Card }) {
  const [items, showTick] = useOptimistic(card.checklist, (all, id: string) =>
    all.map((item) => (item.id === id ? { ...item, done: !item.done } : item)),
  );
  const { run, busy, message } = useRun();
  const done = items.filter((item) => item.done).length;

  function tick(item: Item, popup: HTMLElement | null) {
    const isLast = !item.done && done === items.length - 1;
    run(() => updateItemAction(item.id, { done: !item.done }), {
      show: () => showTick(item.id),
      then: () => isLast && void celebrate(popup),
    });
  }

  return (
    <section aria-label="Checklist" className="space-y-3">
      <h3 className="flex justify-between gap-3 font-medium">
        Checklist
        {items.length > 0 && <span className="text-muted">{done} of {items.length} done</span>}
      </h3>
      {items.length > 0 && (
        <ul className="space-y-1">
          {items.map((item, i) => (
            <ChecklistRow
              key={item.id}
              item={item}
              busy={busy}
              isFirst={i === 0}
              isLast={i === items.length - 1}
              onTick={(popup) => tick(item, popup)}
              onMove={(by) => run(() => moveItemAction(item.id, { by }))}
              onDelete={() => run(() => deleteItemAction(item.id))}
            />
          ))}
        </ul>
      )}
      {message}
      <AddItemForm cardId={card.id} />
    </section>
  );
}

type RowProps = {
  item: Item;
  busy: boolean;
  isFirst: boolean;
  isLast: boolean;
  onTick: (popup: HTMLElement | null) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
};

function ChecklistRow({ item, busy, isFirst, isLast, onTick, onMove, onDelete }: RowProps) {
  const [editing, setEditing] = useState(false);
  const { errors, busy: saving, message, formProps } = useForm(itemSchema, async (data) => {
    const { error } = await updateItemAction(item.id, data);
    if (error !== undefined) return { error };
    setEditing(false);
  });
  if (editing) {
    return (
      <li>
        <form {...formProps} className="space-y-3 rounded-xl border border-line bg-wash p-3">
          <Field label="Item" name="text" autoComplete="off" autoFocus defaultValue={item.text} error={errors.text} />
          {message}
          <SaveOrCancel busy={saving} onCancel={() => setEditing(false)} />
        </form>
      </li>
    );
  }
  return (
    <li className="flex items-start gap-1">
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 py-1.5">
        <input
          type="checkbox"
          checked={item.done}
          onChange={(event) => onTick(event.currentTarget.closest("dialog"))}
          className="mt-0.5 size-5 shrink-0 accent-accent"
        />
        <span className={`min-w-0 wrap-anywhere ${item.done ? "text-muted line-through" : ""}`}>{item.text}</span>
      </label>
      {/* aria-disabled keeps the keyboard's place when an item reaches the top or bottom. */}
      <button type="button" className="icon-btn aria-disabled:opacity-30" title="Move up" aria-label={`Move up ${item.text}`} aria-disabled={isFirst} onClick={() => !isFirst && !busy && onMove(-1)}>
        <ArrowUp aria-hidden className="size-4" />
      </button>
      <button type="button" className="icon-btn aria-disabled:opacity-30" title="Move down" aria-label={`Move down ${item.text}`} aria-disabled={isLast} onClick={() => !isLast && !busy && onMove(1)}>
        <ArrowDown aria-hidden className="size-4" />
      </button>
      <button type="button" className="icon-btn" title="Edit item" aria-label={`Edit item ${item.text}`} onClick={() => setEditing(true)}>
        <Pencil aria-hidden className="size-4" />
      </button>
      <button type="button" className="icon-btn" title="Delete item" aria-label={`Delete item ${item.text}`} onClick={() => !busy && onDelete()}>
        <Trash2 aria-hidden className="size-4" />
      </button>
    </li>
  );
}

function AddItemForm({ cardId }: { cardId: string }) {
  const { errors, busy, message, formProps } = useForm(itemSchema, async (data, form) => {
    const { error } = await addItemAction(cardId, data);
    if (error !== undefined) return { error };
    form.reset();
    playSound("add");
  });
  return (
    <form {...formProps} className="space-y-3">
      <Field label="New item" name="text" autoComplete="off" error={errors.text} />
      {message}
      <button className="btn-quiet" disabled={busy}><Plus aria-hidden className="size-5" />{busy ? "Adding…" : "Add item"}</button>
    </form>
  );
}
