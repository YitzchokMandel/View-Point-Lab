"use client";

import { Check, type LucideIcon, Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, Notice, useForm } from "@/components/form";
import { CoverPicker, IconPicker } from "@/components/picker";
import type { Board } from "@/lib/boards";
import { boardSchema } from "@/lib/validation";
import { createBoardAction, deleteBoardAction, updateBoardAction } from "./actions";

export function CreateBoardForm() {
  const router = useRouter();
  const { errors, busy, message, formProps } = useForm(boardSchema, async (data) => {
    const result = await createBoardAction(data);
    if (result.error !== undefined) return { error: result.error };
    router.push(`/boards/${result.id}`);
  });
  return (
    <form {...formProps} className="space-y-5">
      <div className="max-w-md">
        <Field label="New board name" name="name" autoComplete="off" error={errors.name} />
      </div>
      <IconPicker />
      <CoverPicker />
      {message}
      <button className="btn" disabled={busy}><Plus aria-hidden className="size-5" />{busy ? "Creating…" : "Create board"}</button>
    </form>
  );
}

export function BoardSettingsForm({ board }: { board: Board }) {
  const { errors, busy, message, formProps } = useForm(boardSchema, async (data) => {
    const result = await updateBoardAction(board.id, data);
    return result.error !== undefined ? { error: result.error } : { success: "Your changes are saved." };
  });
  return (
    <form {...formProps} className="space-y-5">
      <div className="max-w-md">
        <Field label="Board name" name="name" autoComplete="off" defaultValue={board.name} error={errors.name} />
      </div>
      <IconPicker defaultValue={board.icon} />
      <CoverPicker defaultValue={board.cover} />
      {board.coverImageId && <p className="text-sm text-muted">Your own picture below is used instead of the cover photo.</p>}
      {message}
      <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>
    </form>
  );
}

export function DeleteBoardButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  return (
    <DeleteButton
      label="Delete board"
      question={`Delete "${name}" and everything on it? This can't be undone.`}
      remove={() => deleteBoardAction(id)}
      onDeleted={() => router.replace("/dashboard")}
    />
  );
}

type DeleteButtonProps = {
  label: string;
  icon?: LucideIcon;
  question: string;
  remove: () => Promise<{ error?: string }>;
  onDeleted?: () => void;
};

export function DeleteButton({ label, icon: Picture = Trash2, question, remove, onDeleted }: DeleteButtonProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onClick() {
    if (!window.confirm(question)) return;
    setBusy(true);
    setError("");
    try {
      const result = await remove();
      if (result.error === undefined) return onDeleted?.();
      setError(result.error);
    } catch {
      setError("We couldn't connect. Check your internet and try again.");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <button type="button" className="btn-quiet" disabled={busy} onClick={onClick}>
        <Picture aria-hidden className="size-5" />
        {busy ? "One moment…" : label}
      </button>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}

export function SaveOrCancel({ busy, onCancel }: { busy: boolean; onCancel: () => void }) {
  return (
    <div className="flex gap-2">
      <button className="btn" disabled={busy}><Check aria-hidden className="size-5" />{busy ? "Saving…" : "Save"}</button>
      <button type="button" className="btn-quiet" disabled={busy} onClick={onCancel}><X aria-hidden className="size-5" />Cancel</button>
    </div>
  );
}
