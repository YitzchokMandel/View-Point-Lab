import { CircleUser, LayoutDashboard, LogIn, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { countWaiting } from "@/lib/sharing";
import { LogoutButton } from "./logout-button";
import { SoundButton } from "./sound-button";

export async function Header() {
  const session = await getSession();
  const waiting = session ? countWaiting(session.user.id) : 0;
  // Every tab in a browser shares one login, so the menu says whose it is.
  const who = session && (session.user.displayUsername ? `@${session.user.displayUsername}` : session.user.name);
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-x-4 px-5 py-2">
        <Link href={session ? "/dashboard" : "/"} className="flex items-center gap-2 py-2 text-xl font-bold tracking-tight text-accent">
          {/* The same picture as the browser tab. */}
          <svg aria-hidden viewBox="0 0 32 32" className="size-8">
            <rect width="32" height="32" rx="7" fill="currentColor" />
            <path d="M8 9h16v4h-6v11h-4V13H8z" fill="#fff" />
          </svg>
          {/* On small phones the menu needs the room. */}
          <span className={session ? "max-[420px]:sr-only" : ""}>Tralo</span>
        </Link>
        <nav aria-label="Main" className="flex items-center font-medium">
          {session ? (
            <>
              <Link href="/dashboard" className="nav-item">
                <LayoutDashboard aria-hidden className="size-5" />
                <span className="sr-only sm:not-sr-only">Dashboard</span>
              </Link>
              <Link href="/people" className="nav-item">
                <span className="relative">
                  <Users aria-hidden className="size-5" />
                  {waiting > 0 && (
                    <span aria-hidden className="absolute -top-2.5 right-3 min-w-5 rounded-full bg-danger px-1 text-center text-xs leading-5 font-bold text-white">
                      {waiting > 99 ? "99+" : waiting}
                    </span>
                  )}
                </span>
                <span className="sr-only sm:not-sr-only">People</span>
                {waiting > 0 && <span className="sr-only">, {waiting} waiting for you</span>}
              </Link>
              <Link href="/account" className="nav-item">
                <CircleUser aria-hidden className="size-5" />
                <span className="sr-only sm:not-sr-only">
                  <span className="sr-only">Account: </span>
                  <span title={who ?? undefined} className="block max-w-32 truncate">{who}</span>
                </span>
              </Link>
              <SoundButton />
              <LogoutButton />
            </>
          ) : (
            <>
              <Link href="/login" className="nav-item"><LogIn aria-hidden className="size-5" />Log in</Link>
              <Link href="/signup" className="nav-item"><UserPlus aria-hidden className="size-5" />Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
