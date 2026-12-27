import { AtSign, CalendarClock, CreditCard, KeyRound, type LucideIcon, Mail, User } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "@/components/form";
import { PAYMENTS_ENABLED, planName } from "@/config/plans";
import type { Access } from "@/lib/access";
import { getAccess, getCustomerId } from "@/lib/billing";
import { requireUser } from "@/lib/session";
import { showsDueTimes } from "@/lib/settings";
import { DueDatesForm, EmailForm, ManageBilling, PasswordForm, ProfileForm, UsernameForm } from "./forms";

export const metadata: Metadata = { title: "Account" };

const formatDate = (date: Date) => date.toLocaleDateString("en-US", { dateStyle: "long" });

function planStatus(access: Access): string {
  if (access.plan === "free") return "You're using the free plan. There's nothing to pay.";
  if (access.endsAt) return `Your access ends on ${formatDate(access.endsAt)}.`;
  if (access.paymentProblem) return "Your last payment didn't go through. Update your card to keep your plan.";
  if (access.renewsAt) return `Renews on ${formatDate(access.renewsAt)}.`;
  return access.source === "purchase" ? "You have lifetime access." : "Your subscription is active.";
}

function Section({ title, icon: Picture, children }: { title: string; icon: LucideIcon; children: React.ReactNode }) {
  return (
    <section className="panel mt-5 grid gap-5 p-6 md:grid-cols-[14rem_1fr]">
      <h2 className="flex items-center gap-3 self-start text-lg">
        <span className="rounded-xl bg-green-soft p-2 text-green-dark"><Picture aria-hidden className="size-5" /></span>
        {title}
      </h2>
      <div className="max-w-md">{children}</div>
    </section>
  );
}

export default async function AccountPage({ searchParams }: PageProps<"/account">) {
  const user = await requireUser();
  const { email, error } = await searchParams;
  const access = getAccess(user.id);

  return (
    <>
      <h1 className="mb-8 text-3xl">Your account</h1>
      <div className="mb-8 empty:hidden">
        {error ? (
          <Notice tone="error">That email link didn&apos;t work. It may have expired, so try the change again.</Notice>
        ) : email === "confirmed" ? (
          <Notice>
            Thanks, that step is confirmed. If your address below hasn&apos;t changed yet, open the link we sent to the
            new address.
          </Notice>
        ) : null}
      </div>
      {PAYMENTS_ENABLED && (<Section title="Plan and payment" icon={CreditCard}>
        <p className="font-medium">{planName(access.plan)}</p>
        <p className="mt-1 text-muted">{planStatus(access)}</p>
        <div className="mt-4 flex flex-wrap items-start gap-3">
          <Link href="/choose-plan" className="btn-quiet">See plans</Link>
          {getCustomerId(user.id) && <ManageBilling />}
        </div>
      </Section>)}
      <Section title="Your details" icon={User}>
        <ProfileForm firstName={user.firstName} lastName={user.lastName} phone={user.phone ?? ""} />
      </Section>
      <Section title="Due dates" icon={CalendarClock}>
        <DueDatesForm showTimes={showsDueTimes(user.id)} />
      </Section>
      <Section title="Username" icon={AtSign}>
        <UsernameForm username={user.displayUsername ?? user.username ?? ""} />
      </Section>
      <Section title="Email address" icon={Mail}>
        <EmailForm email={user.email} />
      </Section>
      <Section title="Password" icon={KeyRound}>
        <PasswordForm />
      </Section>
    </>
  );
}
