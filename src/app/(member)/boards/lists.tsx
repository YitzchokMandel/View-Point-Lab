"use client";

import { Lightbulb, Pencil, Plus } from "lucide-react";
import { startTransition, useEffect, useOptimistic, useState } from "react";
import { Field, Notice, useForm } from "@/components/form";
import { LookIcon, shadesAt } from "@/components/look";
import { IconPicker } from "@/components/picker";
import type { Allowed } from "@/config/roles";
import type { Person } from "@/lib/board-access";
import type { Card, ListWithCards } from "@/lib/boards";
import type { Label } from "@/lib/card-details";
import { celebrate, finishes, getProgress, isDoneList, playSound } from "@/lib/fun";
import { cardSchema, listSchema } from "@/lib/validation";
import {
  createCardAction,
  createListAction,
  deleteListAction,
  moveCardAction,
  updateListAction,
} from "./actions";
import { DeleteButton, SaveOrCancel } from "./forms";
import { CardItem } from "./card-item";
import { CardView } from "./card-view";
import { CardWindow } from "./card-window";
import { LabelFilter } from "./labels";
import type { Me } from "./comments";
import { LiveUpdates } from "./live-updates";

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

type ListsProps = {
  boardId: string;
  lists: ListWithCards[];
  labels: Label[];
  /** People on the board. For viewers, only those assigned to a card. */
  members: Person[];
  me: Me;
  /** The board owner's setting: whether due dates also have a time. */
  showTimes: boolean;
  /** Hides what this person can't do. The server refuses it too. */
  allowed: Allowed;
  /** Set on shared boards, to keep them up to date. */
  live?: { latest: number; access: string };
  /** A card to open straight away. */
  startCardId?: string;
};

export function Lists({ boardId, lists: saved, labels, members, me, showTimes, allowed, live, startCardId }: ListsProps) {
  const readOnly = !allowed.editCards;
  const [lists, showMove] = useOptimistic(saved, withMove);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [drop, setDrop] = useState<Drop | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState(startCardId);
  const [picked, setPicked] = useState<string[]>([]);
  const names = lists.map(({ id, name }) => ({ id, name }));
  const liveCard = lists.flatMap((l) => l.cards).find((c) => c.id === openId);
  // Kept if someone else deletes the card or this person's role changes, so nothing typed is lost.
  const [lastOpen, setLastOpen] = useState<{ card: Card; editing: boolean }>();
  useEffect(() => {
    if (liveCard) setLastOpen((last) => ({ card: liveCard, editing: !readOnly || (last?.card.id === liveCard.id && last.editing) }));
  }, [liveCard, readOnly]);
  const kept = openId && lastOpen?.card.id === openId && lastOpen.editing ? lastOpen.card : undefined;
  const openCard = liveCard ?? kept;
  const openList = lists.find((l) => l.id === liveCard?.listId);
  const isEditing = !readOnly || !!kept;
  const filter = picked.filter((id) => labels.some((l) => l.id === id)); // A picked label may have been deleted.
  const isShown = (card: { labelIds: string[] }) => !filter.length || card.labelIds.some((id) => filter.includes(id));

  function closeCard() {
    setOpenId(undefined);
    setLastOpen(undefined);
    // Otherwise a refresh would open the card again.
    if (window.location.search) window.history.replaceState(null, "", window.location.pathname);
  }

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
      <div role="status" data-updates />
      {live && <LiveUpdates boardId={boardId} {...live} paused={draggedId !== null} />}
      <Progress lists={lists} canAddLists={allowed.manageLists} />
      <LabelFilter labels={labels} picked={filter} onChange={setPicked} />
      <div className="mt-6 flex items-start gap-4 overflow-x-auto p-1 pb-4">
        {lists.map((list, i) => {
          const target = drop?.listId === list.id ? drop : null;
          const cards = list.cards.filter(isShown);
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
              <ListHeading list={list} badge={shadesAt(i).soft} allowed={allowed} />
              {(cards.length > 0 || target) && (
                <ul className="space-y-2">
                  {cards.map((card) => (
                    <CardItem
                      key={card.id}
                      card={card}
                      boardId={boardId}
                      labels={labels}
                      members={members}
                      showTimes={showTimes}
                      readOnly={readOnly}
                      done={isDoneList(list.name)}
                      onOpen={() => setOpenId(card.id)}
                      dragged={card.id === draggedId}
                      dropHere={target?.beforeId === card.id}
                      onDragStart={() => setDraggedId(card.id)}
                      onDragEnd={stopDragging}
                    />
                  ))}
                  {target?.beforeId === null && <li aria-hidden className="h-1 rounded-full bg-accent" />}
                </ul>
              )}
              {cards.length < list.cards.length && (
                <p className="text-sm text-muted">{list.cards.length - cards.length} hidden by the label filter</p>
              )}
              {!readOnly && <AddCardForm listId={list.id} />}
              {readOnly && list.cards.length === 0 && <p className="text-sm text-muted">No cards yet</p>}
            </section>
          );
        })}
        {allowed.manageLists && <AddListForm boardId={boardId} />}
        {!allowed.manageLists && lists.length === 0 && <p className="text-muted">This board is empty so far.</p>}
      </div>
      {openCard && openList && !isEditing && (
        <CardView
          card={openCard}
          listName={openList.name}
          done={isDoneList(openList.name)}
          labels={labels}
          members={members}
          showTimes={showTimes}
          onClose={closeCard}
        />
      )}
      {openCard && isEditing && (
        <CardWindow
          key={openCard.id}
          card={openCard}
          boardId={boardId}
          lists={names}
          labels={labels}
          members={members}
          me={me}
          showTimes={showTimes}
          allowed={allowed}
          stopped={
            !liveCard ? "This card was deleted. Copy anything you want to keep."
            : readOnly ? "You can't change this board any more. Copy anything you want to keep."
            : undefined
          }
          onClose={closeCard}
        />
      )}
    </>
  );
}

function Progress({ lists, canAddLists }: { lists: ListWithCards[]; canAddLists: boolean }) {
  const progress = getProgress(lists);
  if (!progress) {
    if (!canAddLists || lists.some((l) => isDoneList(l.name))) return null;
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

function ListHeading({ list, badge, allowed }: { list: ListWithCards; badge: string; allowed: Allowed }) {
  const [editing, setEditing] = useState(false);
  const { errors, busy, message, formProps } = useForm(listSchema, async (data) => {
    const { error } = await updateListAction(list.id, data);
    if (error !== undefined) return { error };
    setEditing(false);
  });
  if (!editing || !allowed.manageLists) {
    return (
      <div className="flex items-center gap-3">
        <span className={`rounded-lg p-2 ${badge}`}>
          <LookIcon id={list.icon ?? (isDoneList(list.name) ? "check" : "todo")} />
        </span>
        <h2 className="min-w-0 flex-1 text-lg wrap-anywhere">{list.name}</h2>
        {allowed.manageLists && (
          <button type="button" className="icon-btn" title="Edit list" aria-label={`Edit list ${list.name}`} onClick={() => setEditing(true)}>
            <Pencil aria-hidden className="size-4" />
          </button>
        )}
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
      {allowed.deleteCards || list.cards.length === 0 ? (
        <DeleteButton
          label="Delete list"
          question={`Delete "${list.name}" and all its cards? This can't be undone.`}
          remove={() => deleteListAction(list.id)}
        />
      ) : (
        <p className="text-sm text-muted">You can delete this list once it&apos;s empty.</p>
      )}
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
