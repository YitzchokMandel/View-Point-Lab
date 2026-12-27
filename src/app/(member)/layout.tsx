import { Header } from "@/components/header";

// Each page here calls requireUser() itself, because a layout alone
// is not a reliable place to protect a page.
export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-5 py-8 sm:py-10">{children}</main>
    </>
  );
}
