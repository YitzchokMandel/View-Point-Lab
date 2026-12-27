import { Ban } from "lucide-react";
import Image from "next/image";
import { COVERS, coverPath } from "@/config/covers";
import { COLORS, ICONS, STICKERS } from "@/config/looks";
import { LookIcon, SHADES } from "./look";

type Option = { id: string; name: string; picture: React.ReactNode };
type PickerProps = { label: string; name: string; options: Option[]; defaultValue?: string | null; tile?: string; required?: boolean };

/** Radio buttons that look like tiles, so the arrow keys and screen readers work as usual. */
function Picker({ label, name, options, defaultValue, tile = "size-11", required }: PickerProps) {
  const none = { id: "", name: "None", picture: <Ban aria-hidden className="size-5 text-muted" /> };
  return (
    <fieldset>
      <legend className="font-medium">{label}</legend>
      <div className="mt-1.5 flex flex-wrap gap-2">
        {(required ? options : [none, ...options]).map((option) => (
          <label key={option.id} title={option.name} className="relative cursor-pointer">
            <input
              type="radio"
              name={name}
              value={option.id}
              defaultChecked={option.id === (defaultValue ?? "")}
              aria-label={option.name}
              className="peer sr-only"
            />
            <span
              className={`${tile} relative flex items-center justify-center overflow-hidden rounded-lg border border-line bg-white transition hover:border-field peer-checked:border-accent peer-checked:ring-2 peer-checked:ring-accent peer-focus-visible:outline-3 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-accent`}
            >
              {option.picture}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Props = { defaultValue?: string | null };

export function IconPicker({ defaultValue }: Props) {
  const options = ICONS.map((icon) => ({ ...icon, picture: <LookIcon id={icon.id} /> }));
  return <Picker label="Icon" name="icon" options={options} defaultValue={defaultValue} />;
}

export function CoverPicker({ defaultValue }: Props) {
  const options = COVERS.map((cover) => ({
    ...cover,
    picture: <Image src={coverPath(cover.id)} alt="" fill sizes="96px" className="object-cover" />,
  }));
  return <Picker label="Cover photo" name="cover" options={options} defaultValue={defaultValue} tile="h-16 w-24" />;
}

export function StickerPicker({ defaultValue }: Props) {
  const options = STICKERS.map((s) => ({ ...s, picture: <span aria-hidden className="text-xl">{s.emoji}</span> }));
  return <Picker label="Sticker" name="sticker" options={options} defaultValue={defaultValue} />;
}

/** One color is always chosen. */
export function ColorPicker({ defaultValue = COLORS[0].id }: Props) {
  const options = COLORS.map((c) => ({ ...c, picture: <span aria-hidden className={`size-full ${SHADES[c.id].solid}`} /> }));
  return <Picker label="Color" name="color" options={options} defaultValue={defaultValue} required />;
}
