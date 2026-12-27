/** Cards in a list with this name count as finished. */
export const isDoneList = (name: string) => name.trim().toLowerCase() === "done";

/** True when a card goes from an unfinished list into a finished one. */
export function finishes(lists: { id: string; name: string }[], fromId: string, toId: string) {
  const isDone = (id: string) => lists.some((l) => l.id === id && isDoneList(l.name));
  return isDone(toId) && !isDone(fromId);
}

/** How far along a board is, or null if there's nothing to measure. */
export function getProgress(lists: { name: string; cards: unknown[] }[]) {
  const total = lists.reduce((n, l) => n + l.cards.length, 0);
  if (!total || !lists.some((l) => isDoneList(l.name))) return null;
  const done = lists.filter((l) => isDoneList(l.name)).reduce((n, l) => n + l.cards.length, 0);
  const message =
    done === total ? "All done. Brilliant work!"
    : done === 0 ? "Ready when you are."
    : done * 2 < total ? "Nice start!"
    : "Halfway or better. Keep going!";
  return { done, total, message };
}

// ---- Browser only: confetti and sounds ----

const SOUND_KEY = "tralo-sound";
const listeners = new Set<() => void>();

export function soundIsOn() {
  try {
    return localStorage.getItem(SOUND_KEY) === "on";
  } catch {
    return false; // Storage is blocked.
  }
}

export function setSound(on: boolean) {
  try {
    localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {}
  for (const listener of listeners) listener();
}

export function onSoundChange(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

const TUNES = { add: [523, 659], done: [523, 659, 784, 1047] };
let audio: AudioContext | undefined;

export function playSound(tune: keyof typeof TUNES) {
  if (!soundIsOn()) return;
  try {
    const context = (audio ??= new AudioContext());
    void context.resume();
    TUNES[tune].forEach((pitch, i) => {
      const start = context.currentTime + i * 0.09;
      const tone = context.createOscillator();
      const volume = context.createGain();
      tone.frequency.value = pitch;
      volume.gain.setValueAtTime(0.12, start);
      volume.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
      tone.connect(volume).connect(context.destination);
      tone.start(start);
      tone.stop(start + 0.25);
    });
  } catch {} // A missing sound should never get in the way.
}

/** For something just finished. Inside a pop-up window, pass the window, or the confetti would fall behind it. */
export async function celebrate(popup?: HTMLElement | null) {
  playSound("done");
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    const { default: confetti } = await import("canvas-confetti");
    if (!popup) return void confetti({ particleCount: 110, spread: 80, origin: { y: 0.65 } });
    const canvas = document.createElement("canvas");
    canvas.className = "pointer-events-none fixed inset-0 size-full";
    popup.append(canvas);
    await confetti.create(canvas, { resize: true })({ particleCount: 60, spread: 70, origin: { y: 0.65 } });
    canvas.remove();
  } catch {} // Nor should missing confetti.
}
