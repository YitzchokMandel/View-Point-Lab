import Link from "next/link";
import { Header } from "@/components/header";

export default function NotFound() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-5xl px-5 py-16">
        <h1 className="text-3xl">We can&apos;t find that page</h1>
        <p className="mt-3 text-muted">The address may be wrong, or the page may have moved.</p>
        <Link href="/" className="btn mt-6">Go to the home page</Link>
      </main>
    </>
  );
}
