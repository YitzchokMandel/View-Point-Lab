import type { Metadata } from "next";
import Link from "next/link";
import { ForgotPasswordForm } from "./form";

export const metadata: Metadata = { title: "Forgot password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-3xl">Reset your password</h1>
      <p className="mt-2 text-muted">Enter your email address and we&apos;ll send you a link.</p>
      <ForgotPasswordForm />
      <p className="mt-6"><Link href="/login" className="link">Back to log in</Link></p>
    </>
  );
}
