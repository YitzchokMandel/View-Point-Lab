import { ArrowLeft, Lock, Settings } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BoardCover, LookIcon } from "@/components/look";
import { getBoard, getLists } from "@/lib/boards";
import { getLabels } from "@/lib/card-details";
import { requireUser } from "@/lib/session";
import { showsDueTimes } from "@/lib/settings";
import { BoardSettingsForm, DeleteBoardButton } from "../forms";
import { ImageUpload } from "../image-upload";
import { Lists } from "../lists";

export const metadata: Metadata = { title: "Board" };

export default async function BoardPage({ params, searchParams }: PageProps<"/boards/[id]">) {
  const user = await requireUser();
  const board = getBoard(user.id, (await params).id);
  if (!board) notFound();
  const { card } = await searchParams;

  return (
    <>
      <Link href="/dashboard" className="link inline-flex items-center gap-2">
        <ArrowLeft aria-hidden className="size-4" />All boards
      </Link>
      <div className="relative mt-4 flex min-h-44 items-end overflow-hidden rounded-2xl shadow-soft sm:min-h-52">
        <BoardCover board={board} sizes="(min-width: 1152px) 70rem, 100vw" priority />
        {/* Darkens any photo enough to read the name on it. */}
        <div className="absolute inset-0 bg-linear-to-t from-black/80 via-black/45 to-black/5" />
        <div className="relative flex items-center gap-3 p-5 text-white sm:p-6">
          <LookIcon id={board.icon} className="size-9" />
          <h1 className="min-w-0 text-3xl wrap-anywhere">{board.name}</h1>
        </div>
      </div>
      <p className="mt-3 flex items-center gap-2 text-muted">
        <Lock aria-hidden className="size-4 shrink-0" />Only you can see this board. Click a card to open it, or drag it to move it.
      </p>
      <Lists
        boardId={board.id}
        lists={getLists(user.id, board.id)}
        labels={getLabels(user.id, board.id)}
        showTimes={showsDueTimes(user.id)}
        startCardId={typeof card === "string" ? card : undefined}
      />
      <details className="panel mt-8 p-6">
        <summary className="font-medium">
          <Settings aria-hidden className="mr-2 inline size-5 align-text-bottom" />Board settings
        </summary>
        <div className="mt-6 space-y-8">
          <BoardSettingsForm board={board} />
          <ImageUpload target={`board=${board.id}`} imageId={board.coverImageId} />
          <div className="border-t border-line pt-6">
            <DeleteBoardButton id={board.id} name={board.name} />
          </div>
        </div>
      </details>
    </>
  );
}
