import Link from "next/link";
import { getSession } from "@/lib/session";
import { LogoutButton } from "./logout-button";

export async function Header() {
  const session = await getSession();
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-5 py-3">
        <Link href={session ? "/dashboard" : "/"} className="py-2 text-xl font-bold tracking-tight text-accent">
          Tralo
        </Link>
        <nav aria-label="Main" className="flex items-center gap-5 font-medium">
          {session ? (
            <>
              <Link href="/dashboard" className="py-2 hover:text-accent">Dashboard</Link>
              <Link href="/account" className="py-2 hover:text-accent">Account</Link>
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="py-2 hover:text-accent">Log in</Link>
              <Link href="/signup" className="py-2 hover:text-accent">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
