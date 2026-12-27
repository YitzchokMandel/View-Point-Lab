import { Images, LogIn, MousePointer2, PartyPopper, UserPlus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Header } from "@/components/header";
import { shadesAt } from "@/components/look";
import { PAYMENTS_ENABLED } from "@/config/plans";
import { coverPath } from "@/config/covers";

const FEATURES = [
  { icon: Images, title: "Make it yours", text: "Give every board a photo and an icon, and add stickers, colors and pictures to your cards." },
  { icon: MousePointer2, title: "Drag things around", text: "Sort your cards into lists, and drag them into place as things change." },
  { icon: PartyPopper, title: "Celebrate finishing", text: "Move a card to Done, enjoy the confetti, and watch your progress grow." },
];

export default function Home() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-5 py-10 sm:py-16">
        <div className="grid items-center gap-10 lg:grid-cols-2">
          <div>
            <h1 className="max-w-xl text-4xl sm:text-5xl">Start using Tralo for free</h1>
            <p className="mt-5 max-w-lg text-lg text-muted">
              Plan trips, projects and everyday jobs on colorful boards.{" "}
              {PAYMENTS_ENABLED
                ? "Create an account, then pick a paid plan whenever you want more. You don't need a card to sign up."
                : "Everything is free. Create an account and you're in."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="btn"><UserPlus aria-hidden className="size-5" />Create an account</Link>
              <Link href="/login" className="btn-quiet"><LogIn aria-hidden className="size-5" />Log in</Link>
            </div>
          </div>
          <div className="relative aspect-3/2 overflow-hidden rounded-3xl shadow-soft">
            <Image
              src={coverPath("hot-air-balloons")}
              alt="Colorful hot air balloons in a clear sky"
              fill
              priority
              sizes="(min-width: 1024px) 35rem, 100vw"
              className="object-cover"
            />
          </div>
        </div>
        <ul className="mt-14 grid gap-5 md:grid-cols-3">
          {FEATURES.map(({ icon: Picture, title, text }, i) => (
            <li key={title} className="panel p-6">
              <span className={`inline-flex rounded-xl p-3 ${shadesAt(i).soft}`}><Picture aria-hidden className="size-6" /></span>
              <h2 className="mt-4 text-lg">{title}</h2>
              <p className="mt-1 text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
