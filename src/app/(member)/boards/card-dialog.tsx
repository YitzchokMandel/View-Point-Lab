"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

type CardDialogProps = {
  title: string;
  /** Someone wants to close it. The parent decides, and may ask about unsaved changes. */
  onAsk: () => void;
  /** The browser closed it without asking. */
  onClosed: () => void;
  children: React.ReactNode;
};

/** The pop-up window a card opens in. */
export function CardDialog({ title, onAsk, onClosed, children }: CardDialogProps) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  // Left to itself, the browser closes on a second Esc even if the first was refused.
  // This listens on the page, because focus leaves the window when a form in it closes.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      onAsk();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  });

  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      // Other ways to close, such as the back button on a phone.
      onCancel={(event) => {
        if (event.target !== event.currentTarget) return; // From the file picker inside.
        event.preventDefault();
        onAsk();
      }}
      onClose={(event) => !event.currentTarget.open && onClosed()}
      onMouseDown={(event) => event.target === event.currentTarget && onAsk()}
      className="pop-in m-auto max-h-[calc(100dvh-3rem)] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white text-ink backdrop:bg-black/50 max-sm:h-dvh max-sm:max-h-none max-sm:max-w-none max-sm:rounded-none"
    >
      <div className="p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <h2 id={id} className="min-w-0 text-2xl wrap-anywhere">{title}</h2>
          <button type="button" className="icon-btn" aria-label="Close" onClick={onAsk}>
            <X aria-hidden className="size-6" />
          </button>
        </div>
        {children}
      </div>
      <div role="status" data-updates />
    </dialog>
  );
}
