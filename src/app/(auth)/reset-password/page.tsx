import type { Metadata } from "next";
import Link from "next/link";
import { ResetPasswordForm } from "./form";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPasswordPage({ searchParams }: PageProps<"/reset-password">) {
  const { token, error } = await searchParams;
  if (error || typeof token !== "string") {
    return (
      <>
        <h1 className="text-3xl">That link didn&apos;t work</h1>
        <p className="mt-3 text-muted">Reset links work once and expire after 1 hour.</p>
        <Link href="/forgot-password" className="btn mt-6">Get a new link</Link>
      </>
    );
  }
  return (
    <>
      <h1 className="text-3xl">Choose a new password</h1>
      <p className="mt-2 text-muted">This logs you out on all your devices.</p>
      <ResetPasswordForm token={token} />
    </>
  );
}
