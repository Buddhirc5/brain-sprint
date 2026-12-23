/* =====================================================================
   Characters. One set, two framings: "full" (whole body) and "bust" (round
   portrait for lists). Moods drive the face and the body animation.
   ===================================================================== */
import { Suspense, useId, type CSSProperties } from "react";
import { LOOKS, SPECIALS, lookOf, specialOf, type Mood, type SpecialKey } from "./looks";
import { PaintedChibi, paintedLook } from "./Painted";
import type { Equipped } from "../types";
import { BG_FILL } from "../lib/catalog";
import { lazyView } from "../app/lazyView";

export { LOOKS, lookCount, lookOf, specialOf, type Mood } from "./looks";

const Vector = lazyView<ChibiProps>(() => import("./VectorChibi").then((m) => m.VectorChibi));

export interface ChibiProps {
  look: number;
  equipped?: Equipped;
  mood?: Mood;
  variant?: "full" | "bust";
  size?: number;
  still?: boolean;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

export function Chibi({ look, equipped = {}, mood = "idle", variant = "bust", size, still, className = "", style, title }: ChibiProps) {
  const uid = useId().replace(/:/g, "");
  if (paintedLook(look)) {
    const sp = specialOf(look);
    const pbg = equipped.bg && BG_FILL[equipped.bg] ? BG_FILL[equipped.bg][0] : sp ? SPECIALS.find((x) => x.key === sp)!.bg : lookOf(look).bg;
    return <PaintedChibi look={look} equipped={equipped} mood={mood} variant={variant} size={size} still={still} className={className} style={style} title={title} bg={pbg} uid={uid} />;
  }
  return (
    <Suspense fallback={null}>
      <Vector look={look} equipped={equipped} mood={mood} variant={variant} size={size} still={still} className={className} style={style} title={title} />
    </Suspense>
  );
}

/* =====================================================================
   The Ant Arena mascots: Wren the explorer and Puff the bunny (components/Specials.tsx).
   Cheerful moments show Wren, thinking/sad/quiet ones show Puff; pass `who` to choose.
   ===================================================================== */
export function Mascot({ mood = "idle", size = 120, className = "", still, who }: { mood?: Mood; size?: number; className?: string; still?: boolean; who?: SpecialKey }) {
  const uid = useId().replace(/:/g, "");
  const kind: SpecialKey = who ?? (mood === "cheer" || mood === "happy" ? "explorer" : "puff");
  const look = LOOKS.length + SPECIALS.findIndex((x) => x.key === kind);
  if (paintedLook(look)) return <PaintedChibi look={look} mood={mood} variant="full" size={size} still={still} className={`mascot ${className}`} bg="transparent" uid={uid} />;
  return (
    <Suspense fallback={null}>
      <Vector look={look} mood={mood} variant="full" size={size} still={still} className={`mascot ${className}`} />
    </Suspense>
  );
}
