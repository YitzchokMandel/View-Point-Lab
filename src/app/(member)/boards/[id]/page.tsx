import { ArrowLeft, Lock, Settings, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BoardCover, LookIcon } from "@/components/look";
import { boardMembers, openBoard } from "@/lib/board-access";
import { getLists } from "@/lib/boards";
import { getLabels } from "@/lib/card-details";
import { accessKey, latestChange } from "@/lib/changes";
import { requireUser } from "@/lib/session";
import { showsDueTimes } from "@/lib/settings";
import { listViewers } from "@/lib/sharing";
import { BoardSettingsForm, DeleteBoardButton } from "../forms";
import { ImageUpload } from "../image-upload";
import { Lists } from "../lists";
import { MemberNotice, ShareBoard } from "../share";

export const metadata: Metadata = { title: "Board" };

export default async function BoardPage({ params, searchParams }: PageProps<"/boards/[id]">) {
  const user = await requireUser();
  const opened = openBoard(user.id, (await params).id);
  if (!opened) notFound();
  const { board, allowed } = opened;
  const isOwner = opened.role === "owner";
  const people = isOwner
    ? listViewers(user.id).flatMap(({ roles, ...who }) => (roles[board.id] ? [{ ...who, role: roles[board.id] }] : []))
    : [];
  const editors = people.filter((p) => p.role === "editor").length;
  const { card } = await searchParams;
  const lists = getLists(board.userId, board.id);
  // People who can only look are told who is assigned, not who else is on the board.
  const assigned = new Set(lists.flatMap((l) => l.cards).flatMap((c) => c.memberIds));
  const members = boardMembers(board.id).filter((m) => allowed.editCards || assigned.has(m.id));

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
      {isOwner ? (
        <p className="mt-3 flex items-center gap-2 text-muted">
          {people.length > 0 ? <Users aria-hidden className="size-4 shrink-0" /> : <Lock aria-hidden className="size-4 shrink-0" />}
          <span>
            {people.length === 0
              ? "Only you can see this board."
              : `Shared with ${people.length} ${people.length === 1 ? "person" : "people"}, ${editors ? `${editors} can edit` : "view only"}.`}{" "}
            Click a card to open it, or drag it to move it.
          </span>
        </p>
      ) : (
        <MemberNotice boardId={board.id} boardName={board.name} owner={opened.owner} role={opened.role} />
      )}
      <Lists
        boardId={board.id}
        lists={lists}
        labels={getLabels(board.userId, board.id)}
        members={members}
        me={{ id: user.id, isOwner }}
        showTimes={showsDueTimes(board.userId)}
        allowed={allowed}
        live={!isOwner || people.length > 0 ? { latest: latestChange(board.id), access: accessKey(opened) } : undefined}
        startCardId={typeof card === "string" ? card : undefined}
      />
      {isOwner && (
          <details className="panel mt-8 p-6">
            <summary className="font-medium">
              <Users aria-hidden className="mr-2 inline size-5 align-text-bottom" />Share
            </summary>
            <ShareBoard board={{ ...board, hasEditors: editors > 0 }} people={people} />
          </details>
      )}
      {allowed.changeLook && (
          <details className="panel mt-5 p-6">
            <summary className="font-medium">
              <Settings aria-hidden className="mr-2 inline size-5 align-text-bottom" />Board settings
            </summary>
            <div className="mt-6 space-y-8">
              <BoardSettingsForm board={board} />
              <ImageUpload target={`board=${board.id}`} imageId={board.coverImageId} />
              {isOwner && (
                <div className="border-t border-line pt-6">
                  <DeleteBoardButton id={board.id} name={board.name} />
                </div>
              )}
            </div>
          </details>
      )}
    </>
  );
}
