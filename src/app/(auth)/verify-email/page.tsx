import type { Metadata } from "next";
import { ResendForm } from "./form";

export const metadata: Metadata = { title: "Confirm your email" };

export default async function VerifyEmailPage({ searchParams }: PageProps<"/verify-email">) {
  const { error } = await searchParams;
  return (
    <>
      <h1 className="text-3xl">{error ? "That link didn't work" : "Check your email"}</h1>
      <p className="mt-3 text-muted">
        {error
          ? "It may have expired. Enter your email address to get a new one."
          : "We sent you a link. Open it to confirm your address and finish setting up your account."}
      </p>
      {!error && <h2 className="mt-10 text-lg">Didn&apos;t get it?</h2>}
      <ResendForm />
    </>
  );
}
