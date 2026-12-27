import { describe, expect, it } from "vitest";
import {
  backgroundTitle,
  clampBibleFont,
  clampFade,
  clampInset,
  screenMarginFor,
  customBackground,
  customName,
  DEFAULT_SETTINGS,
  parseSettings,
  SETTINGS_VERSION,
} from "./settings";
import { DEFAULT_FOOTER } from "./prayer";

describe("parseSettings", () => {
  it("gives the defaults when nothing is stored", () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it("gives the defaults for a corrupt value", () => {
    expect(parseSettings("{not json")).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings("42")).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid values and falls back on the others", () => {
    const stored = JSON.stringify({
      backgrounds: { bible: "black", prayer: "nope" },
      footers: { bible: true, lyrics: "yes" },
      bibleFontSize: 48,
    });
    const settings = parseSettings(stored);
    expect(settings.backgrounds.bible).toBe("black");
    expect(settings.backgrounds.prayer).toBe("green");
    expect(settings.footers.bible).toBe(true);
    expect(settings.footers.lyrics).toBe(true);
    expect(settings.bibleFontSize).toBe(48);
  });

  it("turns the old size buttons into points", () => {
    expect(
      parseSettings(JSON.stringify({ bibleTextSize: "huge" })).bibleFontSize,
    ).toBe(42);
    expect(parseSettings(null).bibleFontSize).toBe(30);
  });

  it("keeps the verse size in whole points inside the range", () => {
    expect(clampBibleFont(44.6)).toBe(45);
    expect(clampBibleFont(2)).toBe(12);
    expect(clampBibleFont(500)).toBe(120);
    expect(clampBibleFont("big")).toBe(30);
  });

  it("keeps a custom footer text, even an empty one", () => {
    expect(
      parseSettings(JSON.stringify({ footerText: "Welcome" })).footerText,
    ).toBe("Welcome");
    expect(parseSettings(JSON.stringify({ footerText: "" })).footerText).toBe(
      "",
    );
    expect(parseSettings(JSON.stringify({ footerText: 3 })).footerText).toBe(
      DEFAULT_FOOTER,
    );
  });

  it("gives the new lyrics background to settings saved before it existed", () => {
    const old = JSON.stringify({
      backgrounds: { lyrics: "green", bible: "black" },
    });
    const settings = parseSettings(old);
    expect(settings.backgrounds.lyrics).toBe("lyrics");
    expect(settings.backgrounds.bible).toBe("black");
  });

  it("keeps a lyrics background chosen since", () => {
    const saved = JSON.stringify({
      version: SETTINGS_VERSION,
      backgrounds: { lyrics: "green" },
    });
    expect(parseSettings(saved).backgrounds.lyrics).toBe("green");
  });

  it("reads the lyrics position and falls back to centred", () => {
    const saved = JSON.stringify({
      version: SETTINGS_VERSION,
      lyricsAlign: "top",
    });
    expect(parseSettings(saved).lyricsAlign).toBe("top");
    expect(
      parseSettings(JSON.stringify({ lyricsAlign: "left" })).lyricsAlign,
    ).toBe("center");
  });
});

describe("scripture position", () => {
  it("is centred by default and read apart from the lyrics", () => {
    expect(parseSettings(null).bibleAlign).toBe("center");
    const saved = JSON.stringify({ bibleAlign: "top", lyricsAlign: "bottom" });
    expect(parseSettings(saved).bibleAlign).toBe("top");
    expect(parseSettings(saved).lyricsAlign).toBe("bottom");
  });
});

describe("operator backgrounds", () => {
  it("keeps a stored custom background", () => {
    const saved = JSON.stringify({
      version: SETTINGS_VERSION,
      backgrounds: { lyrics: "custom:42-sunday.png", bible: "custom:" },
    });
    const settings = parseSettings(saved);
    expect(settings.backgrounds.lyrics).toBe("custom:42-sunday.png");
    expect(settings.backgrounds.bible).toBe("chalkboard");
  });

  it("round-trips the file name and shows it without stamp or extension", () => {
    expect(customName(customBackground("42-sunday.png"))).toBe("42-sunday.png");
    expect(customName("green")).toBeNull();
    expect(backgroundTitle("42-easter-2026.final.png")).toBe(
      "easter-2026.final",
    );
  });
});

describe("slide transition", () => {
  it("defaults to 1 s", () => {
    expect(parseSettings(null).fadeMs).toBe(1000);
  });

  it("reads a stored duration, 0 included", () => {
    expect(parseSettings(JSON.stringify({ fadeMs: 300 })).fadeMs).toBe(300);
    expect(parseSettings(JSON.stringify({ fadeMs: 0 })).fadeMs).toBe(0);
  });

  it("keeps the duration inside the range, on the steps", () => {
    expect(clampFade(-1000)).toBe(0);
    expect(clampFade(99000)).toBe(10000);
    expect(clampFade(310)).toBe(300);
    expect(clampFade(1650)).toBe(1700);
    expect(clampFade("slow")).toBe(1000);
    expect(clampFade(NaN)).toBe(1000);
  });
});

describe("margins", () => {
  it("is zero everywhere by default", () => {
    const zero = { top: 0, bottom: 0, left: 0, right: 0 };
    expect(parseSettings(null).slideMargin).toEqual(zero);
    expect(parseSettings(null).textPadding).toEqual(zero);
  });

  it("reads each side and ignores what it cannot read", () => {
    const saved = JSON.stringify({
      screenMargin: { left: 4, right: "wide" },
      textPadding: { top: 2.5 },
    });
    const settings = parseSettings(saved);
    expect(settings.textMargin.left).toBe(4);
    expect(settings.textMargin.right).toBe(0);
    expect(settings.textPadding.top).toBe(2.5);
  });

  it("keeps a margin in its range, on halves", () => {
    expect(clampInset("slideMargin", 3.3)).toBe(3.5);
    expect(clampInset("slideMargin", 99)).toBe(20);
    expect(clampInset("textPadding", 99)).toBe(15);
    expect(clampInset("textPadding", -1)).toBe(0);
  });
});

describe("margins per content", () => {
  const zero = { top: 0, bottom: 0, left: 0, right: 0 };

  it("gives the old single margin to all three", () => {
    const settings = parseSettings(
      JSON.stringify({ screenMargin: { top: 3 } }),
    );
    expect(settings.slideMargin.top).toBe(3);
    expect(settings.videoMargin.top).toBe(3);
    expect(settings.textMargin.top).toBe(3);
    expect(settings.textPadding).toEqual(zero);
  });

  it("follows what is on screen", () => {
    const margins = {
      slideMargin: { ...zero, top: 1 },
      videoMargin: { ...zero, top: 2 },
      textMargin: { ...zero, top: 3 },
    };
    const top = (blackout: boolean, video: boolean, image: boolean) =>
      screenMarginFor(margins, { blackout, video, image }).top;
    expect(top(false, false, true)).toBe(1);
    expect(top(false, true, false)).toBe(2);
    expect(top(false, false, false)).toBe(3);
    expect(top(true, true, false)).toBe(3);
  });
});
