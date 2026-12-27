"use client";

import Link from "next/link";
import { DueBadge } from "@/components/due-badge";
import { useNow } from "@/components/use-now";
import type { DueCard } from "@/lib/card-details";
import { isDueSoon } from "@/lib/due";

/** Shown once the browser knows what day it is for this person. */
export function DueSoon({ cards, showTimes }: { cards: DueCard[]; showTimes: boolean }) {
  const now = useNow();
  const soon = now ? cards.filter((card) => isDueSoon(card, now)) : [];
  if (soon.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="text-xl">Due soon</h2>
      <ul className="panel mt-4 divide-y divide-line overflow-hidden">
        {soon.map((card) => (
          <li key={card.id}>
            <Link
              href={`/boards/${card.boardId}?card=${card.id}`}
              className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3 transition-colors hover:bg-wash"
            >
              <span className="min-w-0">
                <span className="block font-medium wrap-anywhere">{card.title}</span>
                <span className="block text-sm text-muted wrap-anywhere">{card.boardName}</span>
              </span>
              <DueBadge due={card} showTimes={showTimes} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
