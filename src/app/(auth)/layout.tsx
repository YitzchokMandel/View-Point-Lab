import Image from "next/image";
import { Header } from "@/components/header";
import { coverPath } from "@/config/covers";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <Header />
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-10 lg:grid-cols-2">
        <main className="mx-auto w-full max-w-md sm:py-6">{children}</main>
        <div className="relative hidden min-h-[36rem] overflow-hidden rounded-3xl shadow-soft lg:block">
          <Image src={coverPath("lake")} alt="" fill sizes="(min-width: 1024px) 35rem, 1px" className="object-cover" />
        </div>
      </div>
    </>
  );
}
