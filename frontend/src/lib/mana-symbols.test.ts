import { describe, expect, it } from "vitest";
import {
  getManaSymbolSvgUrl,
  manaTokenToSvgSlug,
  parseManaCost,
} from "./mana-symbols";

describe("mana-symbols", () => {
  it("normalizes normal, hybrid, Phyrexian, and generic mana tokens to Scryfall SVG slugs", () => {
    expect(manaTokenToSvgSlug("2")).toBe("2");
    expect(manaTokenToSvgSlug("u")).toBe("U");
    expect(manaTokenToSvgSlug("W/B")).toBe("WB");
    expect(manaTokenToSvgSlug("2/G")).toBe("2G");
    expect(manaTokenToSvgSlug("G/W/P")).toBe("GWP");
    expect(manaTokenToSvgSlug("X")).toBe("X");
    expect(manaTokenToSvgSlug("C")).toBe("C");
    expect(getManaSymbolSvgUrl("W/U")).toBe(
      "https://svgs.scryfall.io/card-symbols/WU.svg"
    );
  });

  it("parses single-face and split/MDFC mana costs cleanly", () => {
    const atraxa = parseManaCost("{3}{G}{W}{U}{B}");
    expect(atraxa).toHaveLength(1);
    expect(atraxa[0].map((t) => t.slug)).toEqual(["3", "G", "W", "U", "B"]);

    const fireIce = parseManaCost("{1}{R} // {1}{U}");
    expect(fireIce).toHaveLength(2);
    expect(fireIce[0].map((t) => t.slug)).toEqual(["1", "R"]);
    expect(fireIce[1].map((t) => t.slug)).toEqual(["1", "U"]);
  });

  it("returns empty array for lands or null/blank mana costs", () => {
    expect(parseManaCost(null)).toEqual([]);
    expect(parseManaCost(undefined)).toEqual([]);
    expect(parseManaCost("")).toEqual([]);
    expect(parseManaCost("   ")).toEqual([]);
  });
});
