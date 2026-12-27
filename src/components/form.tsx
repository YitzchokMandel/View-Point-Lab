"use client";

import { Info, TriangleAlert } from "lucide-react";
import { useId, useState } from "react";
import type { z } from "zod";
import { type FieldErrors, fieldErrors } from "@/lib/validation";

type FieldProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "id"> & {
  label: string;
  name: string;
  hint?: string;
  error?: string;
};

export function Field({ label, hint, error, type = "text", ...input }: FieldProps) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-medium">{label}</label>
        {isPassword && (
          <button
            type="button"
            className="link text-sm"
            aria-controls={id}
            aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
            onClick={() => setVisible(!visible)}
          >
            {visible ? "Hide" : "Show"}
          </button>
        )}
      </div>
      <input
        {...input}
        id={id}
        type={isPassword && visible ? "text" : type}
        aria-invalid={!!error}
        aria-describedby={describedBy || undefined}
        className={`mt-1.5 block min-h-11 w-full rounded-lg border bg-white px-3 py-2 ${error ? "border-danger" : "border-field"}`}
      />
      {hint && <p id={`${id}-hint`} className="mt-1.5 text-sm text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="mt-1.5 text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "error"; children: React.ReactNode }) {
  const Picture = tone === "error" ? TriangleAlert : Info;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex gap-3 rounded-xl border px-4 py-3 ${tone === "error" ? "border-danger bg-white text-danger" : "border-line bg-wash"}`}
    >
      <Picture aria-hidden className="mt-0.5 size-5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

type Result = { error?: string; success?: string } | void;

/** Shared form behaviour: checks fields, shows problems, prevents double submits. */
export function useForm<T extends z.ZodType>(schema: T, submit: (data: z.output<T>, form: HTMLFormElement) => Promise<Result>) {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [result, setResult] = useState<{ error?: string; success?: string }>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const parsed = schema.safeParse(Object.fromEntries(new FormData(form)));
    setResult({});
    if (!parsed.success) {
      const found = fieldErrors(parsed.error);
      setErrors(found);
      const first = [...form.elements].find((el) => el instanceof HTMLInputElement && found[el.name]);
      (first as HTMLInputElement | undefined)?.focus();
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      setResult((await submit(parsed.data, form)) ?? {});
    } catch {
      setResult({ error: "We couldn't connect. Check your internet and try again." });
    } finally {
      setBusy(false);
    }
  }

  const message = result.error ? (
    <Notice tone="error">{result.error}</Notice>
  ) : result.success ? (
    <Notice>{result.success}</Notice>
  ) : null;

  return { errors, busy, message, formProps: { onSubmit, noValidate: true, method: "post" as const } };
}
