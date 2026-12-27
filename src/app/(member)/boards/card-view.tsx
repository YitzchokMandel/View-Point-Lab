"use client";

import { Check, Square } from "lucide-react";
import Image from "next/image";
import { DueBadge } from "@/components/due-badge";
import { LastChanged } from "@/components/last-changed";
import type { Card } from "@/lib/boards";
import type { Label } from "@/lib/card-details";
import { CardDialog } from "./card-dialog";
import { LabelChips } from "./labels";

type CardViewProps = {
  card: Card;
  listName: string;
  done: boolean;
  labels: Label[];
  showTimes: boolean;
  onClose: () => void;
};

/** A card for someone who can look but not change anything. */
export function CardView({ card, listName, done, labels, showTimes, onClose }: CardViewProps) {
  const ticked = card.checklist.filter((item) => item.done).length;
  return (
    <CardDialog title={card.title} onAsk={onClose} onClosed={onClose}>
      <div className="mt-4 space-y-6">
        <div className="flex flex-wrap items-center gap-3 text-muted">
          <span className="wrap-anywhere">In {listName}</span>
          {card.dueDate && <DueBadge due={card} showTimes={showTimes} done={done} />}
        </div>
        <LabelChips card={card} labels={labels} />
        {card.imageId && (
          <div className="relative h-64 overflow-hidden rounded-xl bg-wash sm:h-80">
            <Image src={`/api/images/${card.imageId}`} alt="" fill sizes="56rem" unoptimized className="object-contain" />
          </div>
        )}
        <section>
          <h3 className="font-medium">Description</h3>
          <p className={`mt-1 whitespace-pre-wrap wrap-anywhere ${card.description ? "" : "text-muted"}`}>
            {card.description ?? "This card has no description."}
          </p>
        </section>
        {card.checklist.length > 0 && (
          <section>
            <h3 className="flex justify-between gap-3 font-medium">
              Checklist<span className="text-muted">{ticked} of {card.checklist.length} done</span>
            </h3>
            <ul className="mt-2 space-y-2">
              {card.checklist.map((item) => {
                const Picture = item.done ? Check : Square;
                return (
                  <li key={item.id} className="flex items-start gap-3">
                    <Picture aria-hidden className={`mt-0.5 size-5 shrink-0 ${item.done ? "text-accent" : "text-muted"}`} />
                    <span className={`min-w-0 wrap-anywhere ${item.done ? "text-muted line-through" : ""}`}>
                      <span className="sr-only">{item.done ? "Done: " : "Not done: "}</span>{item.text}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <LastChanged by={card.changedBy} at={card.changedAt} />
      </div>
    </CardDialog>
  );
}
