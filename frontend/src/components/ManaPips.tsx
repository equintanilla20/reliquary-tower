/* eslint-disable @next/next/no-img-element */
import type { ManaColorCode } from "@/lib/deck-helpers";
import { getManaSymbolSvgUrl } from "@/lib/mana-symbols";

const COLOR_LABELS: Record<ManaColorCode, string> = {
  W: "White",
  U: "Blue",
  B: "Black",
  R: "Red",
  G: "Green",
  C: "Colorless",
};

interface ManaPipsProps {
  colors: ManaColorCode[];
  size?: "sm" | "md";
}

export function ManaPips({ colors, size = "sm" }: ManaPipsProps) {
  if (colors.length === 0) {
    return null;
  }

  const px = size === "sm" ? 18 : 22;
  const sizeClass = size === "sm" ? "h-[18px] w-[18px]" : "h-[22px] w-[22px]";

  return (
    <div className="flex items-center gap-1" aria-label="Color identity">
      {colors.map((code) => (
        <img
          key={code}
          src={getManaSymbolSvgUrl(code)}
          alt={COLOR_LABELS[code]}
          title={COLOR_LABELS[code]}
          width={px}
          height={px}
          loading="lazy"
          decoding="async"
          className={`${sizeClass} shrink-0 rounded-full drop-shadow-[0_1px_2px_rgba(0,0,0,0.65)]`}
        />
      ))}
    </div>
  );
}
