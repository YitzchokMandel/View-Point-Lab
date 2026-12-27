import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getBoard } from "@/lib/boards";
import { requireUser } from "@/lib/session";
import { DeleteBoardButton, RenameBoardForm } from "../forms";

export const metadata: Metadata = { title: "Board" };

export default async function BoardPage({ params }: PageProps<"/boards/[id]">) {
  const user = await requireUser();
  const board = getBoard(user.id, (await params).id);
  if (!board) notFound();

  return (
    <>
      <Link href="/dashboard" className="link">All boards</Link>
      <h1 className="mt-4 text-3xl wrap-anywhere">{board.name}</h1>
      <p className="mt-2 text-muted">Only you can see this board.</p>
      <section className="mt-8 max-w-md space-y-8 border-t border-line pt-8">
        <RenameBoardForm id={board.id} name={board.name} />
        <DeleteBoardButton id={board.id} name={board.name} />
      </section>
    </>
  );
}
