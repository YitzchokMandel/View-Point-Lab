import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBoard, getLists } from "@/lib/boards";
import { requireUser } from "@/lib/session";
import { DeleteBoardButton, RenameBoardForm } from "../forms";
import { Lists } from "../lists";

export const metadata: Metadata = { title: "Board" };

export default async function BoardPage({ params }: PageProps<"/boards/[id]">) {
  const user = await requireUser();
  const board = getBoard(user.id, (await params).id);
  if (!board) notFound();

  return (
    <>
      <Link href="/dashboard" className="link">All boards</Link>
      <h1 className="mt-4 text-3xl wrap-anywhere">{board.name}</h1>
      <p className="mt-2 text-muted">Only you can see this board. Drag a card to move it.</p>
      <Lists boardId={board.id} lists={getLists(user.id, board.id)} />
      <details className="mt-8 border-t border-line pt-6">
        <summary className="font-medium">Rename or delete this board</summary>
        <div className="mt-6 max-w-md space-y-8">
          <RenameBoardForm id={board.id} name={board.name} />
          <DeleteBoardButton id={board.id} name={board.name} />
        </div>
      </details>
    </>
  );
}
