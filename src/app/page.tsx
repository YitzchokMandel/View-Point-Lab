import Link from "next/link";
import { Header } from "@/components/header";

export default function Home() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-5 py-20 sm:py-28">
        <h1 className="max-w-xl text-4xl sm:text-5xl">Start using Tralo for free</h1>
        <p className="mt-5 max-w-lg text-lg text-muted">
          Create an account, then pick a paid plan whenever you want more. You don&apos;t need a card to sign up.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/signup" className="btn">Create an account</Link>
          <Link href="/login" className="btn-quiet">Log in</Link>
        </div>
      </main>
    </>
  );
}
