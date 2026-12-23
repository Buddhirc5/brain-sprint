/* The characters people can pick: their colours (avatar circles use `bg`) and the two mascots. Data only. */
export type SpecialKey = "explorer" | "puff";
export const SPECIALS: { key: SpecialKey; name: string; bg: string }[] = [
  { key: "explorer", name: "Wren the explorer", bg: "#BDF2D5" },
  { key: "puff", name: "Puff the bunny", bg: "#FFD6E8" },
];

export type Mood = "idle" | "happy" | "sad" | "cheer" | "think" | "angry" | "shock";
export type Hair = "long" | "twin" | "bun" | "bob" | "pony" | "wavy" | "crew" | "side" | "curly" | "spiky" | "quiff" | "buzz";

export interface Look {
  g: "f" | "m";
  skin: string;
  hair: string;
  tips?: string; // two-tone hair ends
  h: Hair;
  top: string;
  trim: string;
  pants: string;
  shoe: string;
  eye: string;
  bg: string;
  beard?: boolean;
}

export const K = { lime: "#C6F432", orange: "#FF5A1F", pink: "#FF7EB6", blue: "#3D7BFF", ink: "#1B1A17", white: "#FFFDF7", yellow: "#FFD84D", pinkS: "#FFD6E8", blueS: "#CFE0FF", mint: "#BDF2D5" };

export const LOOKS: Look[] = [
  { g: "f", skin: "#F6D2B8", hair: "#1E1A1A", h: "long", top: K.ink, trim: K.lime, pants: "#2B2B2B", shoe: K.orange, eye: "#3A2418", bg: K.lime },
  { g: "f", skin: "#F3D6C4", hair: "#F2F0E8", tips: "#9BE22E", h: "wavy", top: K.ink, trim: K.orange, pants: "#34302A", shoe: K.lime, eye: "#3B5A2A", bg: K.pinkS },
  { g: "f", skin: "#E9B48E", hair: "#E8612C", h: "bob", top: K.lime, trim: K.pink, pants: "#3D7BFF", shoe: K.white, eye: "#2E6B3A", bg: K.orange },
  { g: "f", skin: "#C98E68", hair: "#1C1A1A", h: "twin", top: K.orange, trim: K.yellow, pants: K.ink, shoe: K.lime, eye: "#2A1A12", bg: K.blueS },
  { g: "f", skin: "#9A5F3E", hair: "#141414", h: "bun", top: K.pink, trim: K.white, pants: "#5B3A8C", shoe: K.orange, eye: "#24150E", bg: K.lime },
  { g: "f", skin: "#FFE0C7", hair: "#5A3320", h: "pony", top: K.blue, trim: K.lime, pants: K.ink, shoe: K.pink, eye: "#4A2E1E", bg: K.pink },
  { g: "f", skin: "#B97A55", hair: "#2A1F1A", tips: "#FF7EB6", h: "long", top: K.lime, trim: K.ink, pants: "#2E2A26", shoe: K.orange, eye: "#2A1A12", bg: K.mint },
  { g: "f", skin: "#F0C4A2", hair: "#8B4A2B", h: "twin", top: K.pink, trim: K.lime, pants: "#3D7BFF", shoe: K.white, eye: "#3A2418", bg: K.yellow },
  { g: "m", skin: "#D9A07A", hair: "#1C1A1A", h: "side", top: K.blue, trim: K.white, pants: K.ink, shoe: K.orange, eye: "#2A1A12", bg: K.lime },
  { g: "m", skin: "#F2C6A4", hair: "#4A2E1E", h: "quiff", top: K.ink, trim: K.lime, pants: "#3A3A3A", shoe: K.lime, eye: "#3A2418", bg: K.orange },
  { g: "m", skin: "#9A5F3E", hair: "#141414", h: "curly", top: K.orange, trim: K.ink, pants: "#2B2B2B", shoe: K.white, eye: "#24150E", bg: K.blueS },
  { g: "m", skin: "#C98E68", hair: "#1C1A1A", h: "crew", top: K.lime, trim: K.blue, pants: K.ink, shoe: K.orange, eye: "#2A1A12", bg: K.pink, beard: true },
  { g: "m", skin: "#E7B08A", hair: "#E8612C", h: "spiky", top: K.pink, trim: K.ink, pants: "#3D7BFF", shoe: K.lime, eye: "#2E6B3A", bg: K.lime },
  { g: "m", skin: "#B97A55", hair: "#3A2618", h: "buzz", top: K.ink, trim: K.orange, pants: "#2E2A26", shoe: K.pink, eye: "#2A1A12", bg: K.yellow, beard: true },
  { g: "m", skin: "#F0C4A2", hair: "#9A958C", h: "side", top: K.lime, trim: K.pink, pants: K.ink, shoe: K.blue, eye: "#3A2418", bg: K.blueS, beard: true },
  { g: "m", skin: "#7A4A2E", hair: "#141414", h: "spiky", tips: "#C6F432", top: K.blue, trim: K.lime, pants: K.ink, shoe: K.orange, eye: "#24150E", bg: K.pinkS },
];
/** Looks after the regular ones are the special characters (Wren the explorer, Puff the bunny). */
export const lookCount = LOOKS.length + SPECIALS.length; // keep in step with LOOK_COUNT (api/engine.ts) and the database limit
export const specialOf = (look: number): SpecialKey | null => {
  const i = (look | 0) - LOOKS.length;
  return i >= 0 && i < SPECIALS.length ? SPECIALS[i].key : null;
};
export const lookOf = (i: number) => LOOKS[((i | 0) % LOOKS.length + LOOKS.length) % LOOKS.length];
