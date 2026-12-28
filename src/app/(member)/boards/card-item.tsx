"use client";

import { AlignLeft, ListChecks, MessageSquare } from "lucide-react";
import Image from "next/image";
import { DueBadge } from "@/components/due-badge";
import { STICKERS } from "@/config/looks";
import type { Person } from "@/lib/board-access";
import type { Card } from "@/lib/boards";
import type { Label } from "@/lib/card-details";
import { LabelChips } from "./labels";
import { MemberChips } from "./members";

type CardItemProps = {
  card: Card;
  boardId: string;
  labels: Label[];
  members: Person[];
  showTimes: boolean;
  readOnly: boolean;
  /** In a finished list. */
  done: boolean;
  dragged: boolean;
  /** Shows a line above this card: the dragged one would land there. */
  dropHere: boolean;
  onOpen: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
};

export function CardItem({ card, boardId, labels, members, showTimes, readOnly, done, dragged, dropHere, onOpen, onDragStart, onDragEnd }: CardItemProps) {
  const sticker = STICKERS.find((s) => s.id === card.sticker);
  const ticked = card.checklist.filter((item) => item.done).length;
  return (
    <li
      data-card={card.id}
      draggable={!readOnly}
      onClick={onOpen}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = "move";
        // Not plain text, so a stray drop can't type the ID into a text box.
        event.dataTransfer.setData("application/x-tralo-card", card.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={`pop-in relative cursor-pointer rounded-xl border border-line bg-white p-3 shadow-soft hover:border-accent motion-safe:transition ${dragged ? "opacity-50 motion-safe:rotate-3" : ""}`}
    >
      {dropHere && <span aria-hidden className="absolute inset-x-0 -top-2 h-1 rounded-full bg-accent" />}
      {card.imageId && (
        <span className="relative mb-3 block h-32 overflow-hidden rounded-lg">
          {/* Not draggable itself, so dragging it drags the card. */}
          <Image src={`/api/images/${card.imageId}`} alt="" fill sizes="16rem" unoptimized draggable={false} className="object-cover" />
        </span>
      )}
      <LabelChips card={card} labels={labels} />
      <div className="flex items-start gap-2">
        {sticker && <span role="img" aria-label={sticker.name} className="text-xl leading-7">{sticker.emoji}</span>}
        {/* A real link, for the keyboard and for opening a card in a new tab. */}
        <a
          href={`/boards/${boardId}?card=${card.id}`}
          draggable={false}
          className="min-w-0 flex-1 self-center wrap-anywhere"
          onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey) event.stopPropagation();
            else event.preventDefault(); // The card's own click opens it.
          }}
        >
          {card.title}
        </a>
      </div>
      {(card.dueDate || card.checklist.length > 0 || card.description || card.comments.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
          {card.dueDate && <DueBadge due={card} showTimes={showTimes} done={done} />}
          {card.checklist.length > 0 && (
            <span className={`inline-flex items-center gap-1 ${ticked === card.checklist.length ? "font-medium text-green-dark" : ""}`}>
              <ListChecks aria-hidden className="size-4" />
              <span className="sr-only">Checklist: </span>{ticked}/{card.checklist.length}
            </span>
          )}
          {card.description && (
            <span title="Has a description">
              <AlignLeft aria-hidden className="size-4" />
              <span className="sr-only">Has a description</span>
            </span>
          )}
          {card.comments.length > 0 && (
            <span className="inline-flex items-center gap-1" title="Comments">
              <MessageSquare aria-hidden className="size-4" />
              <span className="sr-only">Comments: </span>{card.comments.length}
            </span>
          )}
        </div>
      )}
      <MemberChips card={card} members={members} />
    </li>
  );
}
