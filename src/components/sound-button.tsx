"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useSyncExternalStore } from "react";
import { onSoundChange, playSound, setSound, soundIsOn } from "@/lib/fun";

export function SoundButton() {
  const on = useSyncExternalStore(onSoundChange, soundIsOn, () => false);
  const Picture = on ? Volume2 : VolumeX;
  return (
    <button
      type="button"
      aria-label="Sounds"
      aria-pressed={on}
      title={on ? "Turn sounds off" : "Turn sounds on"}
      className="nav-item"
      onClick={() => {
        setSound(!on);
        if (!on) playSound("add");
      }}
    >
      <Picture aria-hidden className="size-5" />
    </button>
  );
}
