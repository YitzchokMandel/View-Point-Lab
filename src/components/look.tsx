import {
  BookOpen, Briefcase, Camera, CircleCheck, Clock, Dumbbell, Gift, Heart, House, Kanban, Leaf, Lightbulb, ListTodo,
  type LucideIcon, Music, PawPrint, Plane, Rocket, ShoppingCart, Star, Trophy, Utensils,
} from "lucide-react";
import Image from "next/image";
import { coverPath } from "@/config/covers";
import { COLORS } from "@/config/looks";
import type { Board } from "@/lib/boards";

const ICON_PICTURES: Record<string, LucideIcon> = {
  rocket: Rocket, star: Star, heart: Heart, plane: Plane, house: House, book: BookOpen, briefcase: Briefcase,
  trophy: Trophy, music: Music, camera: Camera, food: Utensils, leaf: Leaf, paw: PawPrint, gift: Gift,
  idea: Lightbulb, cart: ShoppingCart, todo: ListTodo, clock: Clock, check: CircleCheck, dumbbell: Dumbbell,
};

/** The picture for an icon ID. Falls back to a plain board. */
export function LookIcon({ id, className = "size-5" }: { id: string | null; className?: string }) {
  const Picture = (id && ICON_PICTURES[id]) || Kanban;
  return <Picture aria-hidden className={`shrink-0 ${className}`} />;
}

// Written out in full, because Tailwind only finds complete class names.
type Shades = { solid: string; soft: string; top: string; left: string };
export const SHADES: Record<string, Shades> = {
  coral: { solid: "bg-coral", soft: "bg-coral-soft text-coral-dark", top: "border-t-coral", left: "border-l-coral" },
  amber: { solid: "bg-amber", soft: "bg-amber-soft text-amber-dark", top: "border-t-amber", left: "border-l-amber" },
  sky: { solid: "bg-sky", soft: "bg-sky-soft text-sky-dark", top: "border-t-sky", left: "border-l-sky" },
  violet: { solid: "bg-violet", soft: "bg-violet-soft text-violet-dark", top: "border-t-violet", left: "border-l-violet" },
  pink: { solid: "bg-pink", soft: "bg-pink-soft text-pink-dark", top: "border-t-pink", left: "border-l-pink" },
  green: { solid: "bg-green", soft: "bg-green-soft text-green-dark", top: "border-t-green", left: "border-l-green" },
};

export const shadesAt = (index: number) => SHADES[COLORS[index % COLORS.length].id];

/** Fills its parent, which must be "relative": an uploaded picture, a photo, or a plain color. */
export function BoardCover({ board, sizes, priority }: { board: Board; sizes: string; priority?: boolean }) {
  const props = { alt: "", fill: true, sizes, priority, className: "object-cover" };
  // Uploaded pictures are private, and Next's image optimizer doesn't pass logins on.
  if (board.coverImageId) return <Image {...props} src={`/api/images/${board.coverImageId}`} unoptimized />;
  if (board.cover) return <Image {...props} src={coverPath(board.cover)} />;
  return <div className={`absolute inset-0 ${shadesAt(parseInt(board.id.slice(0, 4), 16) || 0).solid}`} />;
}
