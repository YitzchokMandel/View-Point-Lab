"use client";

import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { createPortal } from "react-dom";

const EVERY = 10_000;
const SHOW_FOR = 6_000;

type Change = { name: string; text: string };
type Answer = { latest: number; access: string; changes: Change[] };

/** One sentence per person: what they did, or how many things. */
function summarise(changes: Change[]) {
  return [...new Set(changes.map((c) => c.name))].map((name) => {
    const own = changes.filter((c) => c.name === name);
    return own.length === 1 ? `${name} ${own[0].text}` : `${name} made ${own.length} changes`;
  });
}

type Props = {
  boardId: string;
  /** The newest change this page already shows. */
  latest: number;
  access: string;
  /** While dragging, so the board doesn't move under the pointer. */
  paused: boolean;
};

/** Keeps a shared board up to date, and says who changed what. */
export function LiveUpdates({ boardId, latest, access, paused }: Props) {
  const router = useRouter();
  const seen = useRef(latest);
  const asking = useRef(false);
  const [popup, setPopup] = useState<{ id: number; lines: string[]; place: Element } | null>(null);

  const check = useEffectEvent(async () => {
    if (paused || asking.current || document.visibilityState !== "visible") return;
    asking.current = true;
    try {
      const response = await fetch(`/api/boards/${boardId}/changes?after=${seen.current}`);
      if (response.status === 404) router.refresh(); // No longer shared: the page says so.
      if (!response.ok) return;
      const answer: Answer = await response.json();
      seen.current = answer.latest;
      if (answer.latest > latest || answer.access !== access) router.refresh();
      // An open card covers the page, so the message has to go inside it.
      const place = [...document.querySelectorAll("[data-updates]")].at(-1);
      if (answer.changes.length > 0 && place) setPopup({ id: answer.latest, lines: summarise(answer.changes), place });
    } catch {
      // Offline. The next check tries again.
    } finally {
      asking.current = false;
    }
  });

  useEffect(() => {
    const timer = setInterval(() => void check(), EVERY);
    const onVisible = () => void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!popup) return;
    const timer = setTimeout(() => setPopup(null), SHOW_FOR);
    return () => clearTimeout(timer);
  }, [popup]);

  if (!popup) return null;
  return createPortal(
    <div key={popup.id} className="update-popup fixed top-4 right-18 left-4 z-50 mx-auto flex max-w-md items-start gap-3 rounded-xl bg-ink px-4 py-3 text-white shadow-soft">
      <div className="min-w-0 flex-1 wrap-anywhere">{popup.lines.map((line) => <p key={line}>{line}</p>)}</div>
      <button type="button" aria-label="Close message" onClick={() => setPopup(null)}><X aria-hidden className="size-5" /></button>
    </div>,
    popup.place,
  );
}
