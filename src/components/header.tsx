import { CircleUser, LayoutDashboard, LogIn, UserPlus } from "lucide-react";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { LogoutButton } from "./logout-button";
import { SoundButton } from "./sound-button";

export async function Header() {
  const session = await getSession();
  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-x-4 px-5 py-2">
        <Link href={session ? "/dashboard" : "/"} className="flex items-center gap-2 py-2 text-xl font-bold tracking-tight text-accent">
          {/* The same picture as the browser tab. */}
          <svg aria-hidden viewBox="0 0 32 32" className="size-8">
            <rect width="32" height="32" rx="7" fill="currentColor" />
            <path d="M8 9h16v4h-6v11h-4V13H8z" fill="#fff" />
          </svg>
          Tralo
        </Link>
        <nav aria-label="Main" className="flex items-center font-medium">
          {session ? (
            <>
              <Link href="/dashboard" className="nav-item">
                <LayoutDashboard aria-hidden className="size-5" />
                <span className="sr-only sm:not-sr-only">Dashboard</span>
              </Link>
              <Link href="/account" className="nav-item">
                <CircleUser aria-hidden className="size-5" />
                <span className="sr-only sm:not-sr-only">Account</span>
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
