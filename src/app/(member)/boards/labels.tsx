"use client";

import { Check, Filter, Pencil, Plus, X } from "lucide-react";
import { useOptimistic, useState } from "react";
import { Field, useForm } from "@/components/form";
import { SHADES } from "@/components/look";
import { ColorPicker } from "@/components/picker";
import type { Card } from "@/lib/boards";
import type { Label } from "@/lib/card-details";
import { labelSchema } from "@/lib/validation";
import { createLabelAction, deleteLabelAction, setCardLabelAction, updateLabelAction } from "./actions";
import { DeleteButton, SaveOrCancel } from "./forms";
import { useRun } from "./use-run";

const chip = (color: string) => `rounded-md px-2 py-0.5 text-sm font-medium wrap-anywhere ${SHADES[color]?.soft ?? "bg-wash"}`;

export function LabelChips({ card, labels }: { card: Card; labels: Label[] }) {
  const own = labels.filter((l) => card.labelIds.includes(l.id));
  if (own.length === 0) return null;
  return (
    <span className="mb-2 flex flex-wrap gap-1">
      <span className="sr-only">Labels:</span>
      {own.map((l) => <span key={l.id} className={chip(l.color)}>{l.name}</span>)}
    </span>
  );
}

type ToggleProps = { label: Label; on: boolean; onClick: () => void };

function LabelToggle({ label, on, onClick }: ToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`${chip(label.color)} inline-flex min-h-9 items-center gap-1.5 px-3 text-left transition ${on ? "ring-2 ring-accent" : "hover:brightness-95"}`}
    >
      {on && <Check aria-hidden className="size-4 shrink-0" />}
      {label.name}
    </button>
  );
}

const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);

type FilterProps = { labels: Label[]; picked: string[]; onChange: (picked: string[]) => void };

export function LabelFilter({ labels, picked, onChange }: FilterProps) {
  if (labels.length === 0) return null;
  return (
    <div role="group" aria-label="Show cards with label" className="mt-6 flex flex-wrap items-center gap-2">
      <span className="flex items-center gap-2 font-medium"><Filter aria-hidden className="size-4" />Show</span>
      {labels.map((label) => (
        <LabelToggle key={label.id} label={label} on={picked.includes(label.id)} onClick={() => onChange(toggled(picked, label.id))} />
      ))}
      {picked.length > 0 && (
        <button type="button" className="link inline-flex min-h-9 items-center gap-1 px-2" onClick={() => onChange([])}>
          <X aria-hidden className="size-4" />Clear
        </button>
      )}
    </div>
  );
}

/** Picks labels for one card and, if allowed, manages the board's labels. */
export function CardLabels({ card, boardId, labels, canManage }: { card: Card; boardId: string; labels: Label[]; canManage: boolean }) {
  const [on, showToggle] = useOptimistic(card.labelIds, toggled);
  const [editing, setEditing] = useState<string | null>(null); // A label's ID, or "new".
  const { run, message } = useRun();
  const label = labels.find((l) => l.id === editing);

  return (
    <section aria-label="Labels" className="space-y-3">
      <h3 className="font-medium">Labels</h3>
      {labels.length === 0 && editing !== "new" && <p className="text-muted">This board has no labels yet.</p>}
      <ul className="flex flex-wrap gap-x-3 gap-y-2">
        {labels.map((l) => (
          <li key={l.id} className="flex items-center">
            <LabelToggle
              label={l}
              on={on.includes(l.id)}
              onClick={() =>
                run(() => setCardLabelAction(card.id, { labelId: l.id, on: !on.includes(l.id) }), { show: () => showToggle(l.id) })
              }
            />
            {canManage && (
              <button type="button" className="icon-btn" title="Edit label" aria-label={`Edit label ${l.name}`} onClick={() => setEditing(l.id)}>
                <Pencil aria-hidden className="size-4" />
              </button>
            )}
          </li>
        ))}
      </ul>
      {message}
      {!canManage ? null : editing === "new" || label ? (
        <LabelForm key={editing} boardId={boardId} label={label} onClose={() => setEditing(null)} />
      ) : (
        <button type="button" className="btn-quiet" onClick={() => setEditing("new")}>
          <Plus aria-hidden className="size-5" />New label
        </button>
      )}
    </section>
  );
}

function LabelForm({ boardId, label, onClose }: { boardId: string; label?: Label; onClose: () => void }) {
  const { errors, busy, message, formProps } = useForm(labelSchema, async (data) => {
    const { error } = label ? await updateLabelAction(label.id, data) : await createLabelAction(boardId, data);
    if (error !== undefined) return { error };
    onClose();
  });
  return (
    <div className="space-y-3 rounded-xl border border-line bg-wash p-4">
      <form {...formProps} className="space-y-3">
        <Field label="Label name" name="name" autoComplete="off" autoFocus placeholder="Urgent" defaultValue={label?.name} error={errors.name} />
        <ColorPicker defaultValue={label?.color} />
        {message}
        <SaveOrCancel busy={busy} onCancel={onClose} />
      </form>
      {label && (
        <DeleteButton
          label="Delete label"
          question={`Delete "${label.name}" and take it off every card? This can't be undone.`}
          remove={() => deleteLabelAction(label.id)}
          onDeleted={onClose}
        />
      )}
    </div>
  );
}
