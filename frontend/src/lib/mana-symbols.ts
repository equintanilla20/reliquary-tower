export interface ManaSymbolToken {
  /** Original token text inside braces, e.g. "2", "U", "W/B", "G/P", "X". */
  raw: string;
  /** Scryfall SVG filename slug, e.g. "2", "U", "WB", "GP", "X". */
  slug: string;
  /** Official Scryfall SVG URL for this symbol. */
  svgUrl: string;
}

export const SCRYFALL_SYMBOL_BASE_URL =
  "https://svgs.scryfall.io/card-symbols";

const SPECIAL_SYMBOL_SLUGS: Record<string, string> = {
  "∞": "INFINITY",
  "½": "HALF",
  "1/2": "HALF",
};

/**
 * Converts a raw Scryfall mana symbol token (without braces) into its SVG slug.
 * Examples:
 *  - "W" -> "W"
 *  - "2" -> "2"
 *  - "W/B" -> "WB"
 *  - "2/G" -> "2G"
 *  - "G/W/P" -> "GWP"
 */
export function manaTokenToSvgSlug(rawToken: string): string {
  const trimmed = rawToken.trim();
  if (SPECIAL_SYMBOL_SLUGS[trimmed]) {
    return SPECIAL_SYMBOL_SLUGS[trimmed];
  }
  return trimmed.replace(/\//g, "").toUpperCase();
}

export function getManaSymbolSvgUrl(rawToken: string): string {
  const slug = manaTokenToSvgSlug(rawToken);
  return `${SCRYFALL_SYMBOL_BASE_URL}/${encodeURIComponent(slug)}.svg`;
}

/**
 * Parses a Scryfall mana cost string (including split/MDFC costs separated by `//`)
 * into an array of faces, each containing its ordered mana symbol tokens.
 */
export function parseManaCost(
  manaCost: string | null | undefined
): ManaSymbolToken[][] {
  if (!manaCost || !manaCost.trim()) {
    return [];
  }

  const faces: ManaSymbolToken[][] = [];
  for (const rawFace of manaCost.split("//")) {
    const tokens: ManaSymbolToken[] = [];
    const regex = /\{([^}]+)\}/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(rawFace)) !== null) {
      const raw = match[1].trim();
      if (!raw) continue;
      tokens.push({
        raw,
        slug: manaTokenToSvgSlug(raw),
        svgUrl: getManaSymbolSvgUrl(raw),
      });
    }
    if (tokens.length > 0) {
      faces.push(tokens);
    }
  }

  return faces;
}
