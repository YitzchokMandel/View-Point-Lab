import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/form";
import { redirectIfLoggedIn } from "@/lib/session";
import { LoginForm } from "./form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  await redirectIfLoggedIn();
  const { reset } = await searchParams;
  return (
    <>
      <h1 className="text-3xl">Log in</h1>
      <p className="mt-2 text-muted">
        New to Tralo? <Link href="/signup" className="link">Create an account</Link>
      </p>
      {reset === "done" && (
        <div className="mt-6"><Notice>Your password is changed. Log in with the new one.</Notice></div>
      )}
      <LoginForm />
    </>
  );
}
