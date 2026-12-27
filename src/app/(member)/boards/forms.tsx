"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Field, Notice, useForm } from "@/components/form";
import { boardSchema } from "@/lib/validation";
import { createBoardAction, deleteBoardAction, renameBoardAction } from "./actions";

export function CreateBoardForm() {
  const router = useRouter();
  const { errors, busy, message, formProps } = useForm(boardSchema, async (data) => {
    const result = await createBoardAction(data);
    if (result.error !== undefined) return { error: result.error };
    router.push(`/boards/${result.id}`);
  });
  return (
    <form {...formProps} className="max-w-md space-y-5">
      <Field label="New board name" name="name" autoComplete="off" error={errors.name} />
      {message}
      <button className="btn" disabled={busy}>{busy ? "Creating…" : "Create board"}</button>
    </form>
  );
}

export function RenameBoardForm({ id, name }: { id: string; name: string }) {
  const { errors, busy, message, formProps } = useForm(boardSchema, async (data) => {
    const result = await renameBoardAction(id, data);
    return result.error !== undefined ? { error: result.error } : { success: "The new name is saved." };
  });
  return (
    <form {...formProps} className="space-y-5">
      <Field label="Board name" name="name" autoComplete="off" defaultValue={name} error={errors.name} />
      {message}
      <button className="btn" disabled={busy}>{busy ? "Saving…" : "Save name"}</button>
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
  question: string;
  remove: () => Promise<{ error?: string }>;
  onDeleted?: () => void;
};

export function DeleteButton({ label, question, remove, onDeleted }: DeleteButtonProps) {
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
        {busy ? "Deleting…" : label}
      </button>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
