/* eslint-disable @next/next/no-img-element */
import { Fragment } from "react";
import { parseManaCost } from "@/lib/mana-symbols";

interface ManaCostProps {
  manaCost: string | null | undefined;
  size?: "sm" | "md";
}

const SIZE_CONFIG = {
  sm: { px: 15, className: "h-[15px] w-[15px]" },
  md: { px: 18, className: "h-[18px] w-[18px]" },
} as const;

export function ManaCost({ manaCost, size = "sm" }: ManaCostProps) {
  const faces = parseManaCost(manaCost);
  if (faces.length === 0) {
    return null;
  }

  const { px, className } = SIZE_CONFIG[size];

  return (
    <span
      className="inline-flex shrink-0 items-center gap-0.5 align-middle"
      aria-label={`Mana cost ${manaCost}`}
    >
      {faces.map((face, faceIndex) => (
        <Fragment key={faceIndex}>
          {faceIndex > 0 && (
            <span
              className="mx-0.5 font-mono text-[10px] text-ink-muted"
              aria-hidden="true"
            >
              {"//"}
            </span>
          )}
          <span className="inline-flex items-center gap-[2px]">
            {face.map((symbol, symIndex) => (
              <img
                key={`${faceIndex}-${symIndex}-${symbol.slug}`}
                src={symbol.svgUrl}
                alt={`{${symbol.raw}}`}
                title={`{${symbol.raw}}`}
                width={px}
                height={px}
                loading="lazy"
                decoding="async"
                className={`${className} shrink-0 rounded-full drop-shadow-[0_1px_1px_rgba(0,0,0,0.65)]`}
              />
            ))}
          </span>
        </Fragment>
      ))}
    </span>
  );
}
