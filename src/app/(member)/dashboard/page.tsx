import type { Metadata } from "next";
import Link from "next/link";
import { PAYMENTS_ENABLED, planName } from "@/config/plans";
import { getAccess } from "@/lib/billing";
import { listBoards } from "@/lib/boards";
import { requireUser } from "@/lib/session";
import { CreateBoardForm } from "../boards/forms";
import { PaymentPending } from "./payment-pending";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  const user = await requireUser();
  const { checkout } = await searchParams;
  const access = getAccess(user.id);
  const boards = listBoards(user.id);

  return (
    <>
      <h1 className="text-3xl">Hello, {user.firstName}</h1>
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
      <section className="mt-8">
        <h2 className="text-xl">Your boards</h2>
        {boards.length === 0 ? (
          <p className="mt-2 text-muted">You don&apos;t have any boards yet. Create your first one below.</p>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {boards.map((board) => (
              <li key={board.id}>
                <Link
                  href={`/boards/${board.id}`}
                  className="block h-full min-h-24 rounded-lg border border-line bg-wash p-4 font-semibold wrap-anywhere hover:border-accent"
                >
                  {board.name}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="mt-10 border-t border-line pt-8">
        <CreateBoardForm />
      </section>
    </>
  );
}
