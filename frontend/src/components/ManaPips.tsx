import type { ManaColorCode } from "@/lib/deck-helpers";

const PIP_STYLES: Record<
  ManaColorCode,
  { label: string; classes: string }
> = {
  W: {
    label: "White",
    classes: "bg-[#f8f5d6] text-[#1a1b24] border-[#fbf665]/70",
  },
  U: {
    label: "Blue",
    classes: "bg-[#3a7bd5] text-white border-[#73fffe]/60",
  },
  B: {
    label: "Black",
    classes: "bg-[#221d2e] text-[#d6d0e8] border-[#6287f8]/60",
  },
  R: {
    label: "Red",
    classes: "bg-[#d94826] text-white border-[#ff6e27]/80",
  },
  G: {
    label: "Green",
    classes: "bg-[#1f7a4c] text-[#e9fff2] border-[#5eead4]/50",
  },
  C: {
    label: "Colorless",
    classes: "bg-[#383e65] text-[#eef2ff] border-[#98a2c7]/50",
  },
};

interface ManaPipsProps {
  colors: ManaColorCode[];
  size?: "sm" | "md";
}

export function ManaPips({ colors, size = "sm" }: ManaPipsProps) {
  if (colors.length === 0) {
    return null;
  }

  const dimensions =
    size === "sm" ? "h-5 w-5 text-[10px]" : "h-6 w-6 text-xs";

  return (
    <div className="flex items-center gap-1" aria-label="Color identity">
      {colors.map((code) => {
        const style = PIP_STYLES[code];
        return (
          <span
            key={code}
            title={style.label}
            className={`inline-flex items-center justify-center rounded-full border font-mono font-bold leading-none ${dimensions} ${style.classes}`}
          >
            {code}
          </span>
        );
      })}
    </div>
  );
}
