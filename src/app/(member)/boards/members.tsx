"use client";

import { Check } from "lucide-react";
import { useOptimistic } from "react";
import { PersonName } from "@/components/person-name";
import type { Person } from "@/lib/board-access";
import type { Card } from "@/lib/boards";
import { setCardMemberAction } from "./actions";
import { useRun } from "./use-run";

/** Like "AL" for Ada Lovelace. Spread, so emoji and rare letters aren't cut in half. */
function initials(name: string) {
  const words = name.trim().split(/\s+/);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : words;
  return picked.map((word) => [...word][0] ?? "").join("").toUpperCase();
}

/** The people assigned to a card, small enough for the board. */
export function MemberChips({ card, members }: { card: Card; members: Person[] }) {
  const own = members.filter((m) => card.memberIds.includes(m.id));
  if (own.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap justify-end gap-1">
      <span className="sr-only">Assigned to:</span>
      {own.map((m) => (
        <span key={m.id} title={m.name} className="inline-flex size-8 items-center justify-center rounded-full bg-ink text-xs font-medium text-white">
          <span aria-hidden>{initials(m.name)}</span>
          <span className="sr-only">{m.name}</span>
        </span>
      ))}
    </div>
  );
}

const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

/** Picks who a card is assigned to. */
export function CardMembers({ card, members }: { card: Card; members: Person[] }) {
  const [on, showToggle] = useOptimistic(card.memberIds, toggled);
  const { run, message } = useRun();
  return (
    <section aria-label="Assigned to" className="space-y-3">
      <h3 className="font-medium">Assigned to</h3>
      <ul className="flex flex-wrap gap-2">
        {members.map((m) => {
          const isOn = on.includes(m.id);
          return (
            <li key={m.id}>
              <button
                type="button"
                aria-pressed={isOn}
                onClick={() => run(() => setCardMemberAction(card.id, { memberId: m.id, on: !isOn }), { show: () => showToggle(m.id) })}
                className={`inline-flex min-h-9 items-center gap-1.5 rounded-md bg-wash px-3 text-left text-sm transition ${isOn ? "ring-2 ring-accent" : "hover:brightness-95"}`}
              >
                {isOn && <Check aria-hidden className="size-4 shrink-0" />}
                <PersonName person={m} />
              </button>
            </li>
          );
        })}
      </ul>
      {message}
    </section>
  );
}
