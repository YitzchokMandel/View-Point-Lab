import type { Metadata } from "next";
import Link from "next/link";
import { redirectIfLoggedIn } from "@/lib/session";
import { SignUpForm } from "./form";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignUpPage() {
  await redirectIfLoggedIn();
  return (
    <>
      <h1 className="text-3xl">Create your account</h1>
      <p className="mt-2 text-muted">
        Already have one? <Link href="/login" className="link">Log in</Link>
      </p>
      <SignUpForm />
    </>
  );
}
