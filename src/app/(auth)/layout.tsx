import { Header } from "@/components/header";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-md px-5 py-10 sm:py-16">{children}</main>
    </>
  );
}
