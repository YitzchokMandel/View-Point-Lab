"use client";

import { useId, useState } from "react";
import { Field, useForm } from "@/components/form";
import type { ListWithCards } from "@/lib/boards";
import { cardEditSchema, cardSchema, listSchema } from "@/lib/validation";
import {
  createCardAction,
  createListAction,
  deleteCardAction,
  deleteListAction,
  renameListAction,
  updateCardAction,
} from "./actions";
import { DeleteButton } from "./forms";

type Card = ListWithCards["cards"][number];
type ListName = { id: string; name: string };

export function Lists({ boardId, lists }: { boardId: string; lists: ListWithCards[] }) {
  const names = lists.map(({ id, name }) => ({ id, name }));
  return (
    <div className="mt-8 flex items-start gap-4 overflow-x-auto p-1 pb-4">
      {lists.map((list) => (
        <section key={list.id} aria-label={list.name} className="w-72 shrink-0 space-y-4 rounded-lg border border-line bg-wash p-4">
          <ListHeading list={list} />
          {list.cards.length > 0 && (
            <ul className="space-y-2">
              {list.cards.map((card) => (
                <CardItem key={card.id} card={card} lists={names} />
              ))}
            </ul>
          )}
          <AddCardForm listId={list.id} />
        </section>
      ))}
      <AddListForm boardId={boardId} />
    </div>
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

function CardItem({ card, lists }: { card: Card; lists: ListName[] }) {
  const [editing, setEditing] = useState(false);
  const selectId = useId();
  const { errors, busy, message, formProps } = useForm(cardEditSchema, async (data) => {
    const { error } = await updateCardAction(card.id, data);
    if (error !== undefined) return { error };
    setEditing(false);
  });
  if (!editing) {
    return (
      <li className="flex items-start justify-between gap-3 rounded-lg border border-line bg-white p-3">
        <span className="wrap-anywhere">{card.title}</span>
        <button type="button" className="link text-sm" aria-label={`Edit card ${card.title}`} onClick={() => setEditing(true)}>
          Edit
        </button>
      </li>
    );
  }
  return (
    <li className="space-y-3 rounded-lg border border-line bg-white p-3">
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
