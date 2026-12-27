"use client";

import { ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Notice } from "@/components/form";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, TOO_BIG, UPLOAD_TYPES } from "@/config/uploads";
import { DeleteButton } from "./forms";

const OFFLINE = "We couldn't connect. Check your internet and try again.";

async function problemWith(response: Response): Promise<string | undefined> {
  if (response.ok) return undefined;
  const body = await response.json().catch(() => null);
  return body?.message ?? "Something went wrong. Try again.";
}

/** Adds, changes or removes the picture on a board ("board=ID") or card ("card=ID"). */
export function ImageUpload({ target, imageId }: { target: string; imageId: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function upload(file: File) {
    if (file.size > MAX_UPLOAD_BYTES) return setError(TOO_BIG);
    setBusy(true);
    setError("");
    try {
      const problem = await problemWith(await fetch(`/api/images?${target}`, { method: "POST", body: file }));
      if (problem) setError(problem);
      else router.refresh();
    } catch {
      setError(OFFLINE);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-3">
      <p className="font-medium">Your own picture</p>
      <input
        ref={input}
        type="file"
        accept={UPLOAD_TYPES}
        aria-label="Choose a picture"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = ""; // So the same file can be picked again.
          if (file) void upload(file);
        }}
      />
      <div className="flex flex-wrap items-start gap-2">
        <button type="button" className="btn-quiet" disabled={busy} onClick={() => input.current?.click()}>
          <ImagePlus aria-hidden className="size-5" />
          {busy ? "Uploading…" : imageId ? "Change picture" : "Upload picture"}
        </button>
        {imageId && (
          <DeleteButton
            key={imageId}
            label="Remove picture"
            question="Remove this picture?"
            remove={async () => ({ error: await problemWith(await fetch(`/api/images/${imageId}`, { method: "DELETE" })) })}
            onDeleted={() => router.refresh()}
          />
        )}
      </div>
      <p className="text-sm text-muted">JPEG, PNG or WebP, up to {MAX_UPLOAD_MB} MB. Anyone you share the board with can see it.</p>
      {error && <Notice tone="error">{error}</Notice>}
    </div>
  );
}
