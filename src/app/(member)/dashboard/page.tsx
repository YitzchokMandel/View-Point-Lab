import { Kanban } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BoardCover, LookIcon } from "@/components/look";
import { PAYMENTS_ENABLED, planName } from "@/config/plans";
import { getAccess } from "@/lib/billing";
import { listBoards } from "@/lib/boards";
import { getDueCards } from "@/lib/card-details";
import { requireUser } from "@/lib/session";
import { showsDueTimes } from "@/lib/settings";
import { CreateBoardForm } from "../boards/forms";
import { DueSoon } from "./due-soon";
import { PaymentPending } from "./payment-pending";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const { checkout } = await searchParams;
  const access = getAccess(user.id);
  const boards = listBoards(user.id);

  return (
    <>
      <h1 className="text-3xl">Hello, {user.firstName} <span aria-hidden>👋</span></h1>
      <p className="mt-2 text-muted">
        {PAYMENTS_ENABLED ? (
          <>
            You&apos;re on the {planName(access.plan)} plan.{" "}
            {access.plan !== "pro" && <Link href="/choose-plan" className="link">See paid plans</Link>}
          </>
        ) : (
          "Everything here is free to use."
        )}
      </p>
      {checkout === "done" && access.plan === "free" && <PaymentPending />}
      <DueSoon cards={getDueCards(user.id)} showTimes={showsDueTimes(user.id)} />
      <section className="mt-8">
        <h2 className="text-xl">Your boards</h2>
        {boards.length === 0 ? (
          <div className="panel mt-4 flex items-center gap-4 p-6">
            <span className="rounded-xl bg-sky-soft p-3 text-sky-dark"><Kanban aria-hidden className="size-7" /></span>
            <p className="text-muted">You don&apos;t have any boards yet. Create your first one below.</p>
          </div>
        ) : (
          <ul className="mt-4 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((board) => (
              <li key={board.id}>
                <Link
                  href={`/boards/${board.id}`}
                  className="panel block h-full overflow-hidden transition hover:border-accent motion-safe:hover:-translate-y-1"
                >
                  <span className="relative block h-32">
                    <BoardCover board={board} sizes="(min-width: 1024px) 23rem, (min-width: 640px) 50vw, 100vw" />
                  </span>
                  <span className="flex items-center gap-3 p-4 font-semibold">
                    <span className="text-accent"><LookIcon id={board.icon} /></span>
                    <span className="min-w-0 wrap-anywhere">{board.name}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="panel mt-10 p-6">
        <h2 className="mb-5 text-xl">Create a board</h2>
        <CreateBoardForm />
      </section>
    </>
  );
}
