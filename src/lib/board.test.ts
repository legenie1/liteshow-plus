import { describe, expect, it } from "vitest";
import { boardKindForTab, parseBoardKind, screenBackground } from "./board";
import { DEFAULT_SETTINGS } from "./settings";
import type { PrayerPoint } from "./types";

describe("boardKindForTab", () => {
  it("gives the section for the tabs that have a background", () => {
    expect(boardKindForTab("bible")).toBe("bible");
    expect(boardKindForTab("lyrics")).toBe("lyrics");
    expect(boardKindForTab("prayer")).toBe("prayer");
    expect(boardKindForTab("dictionary")).toBe("dictionary");
  });

  it("gives none for slides and videos", () => {
    expect(boardKindForTab("slides")).toBeNull();
    expect(boardKindForTab("videos")).toBeNull();
  });
});

describe("parseBoardKind", () => {
  it("keeps a known section and drops anything else", () => {
    expect(parseBoardKind("lyrics")).toBe("lyrics");
    expect(parseBoardKind("")).toBeNull();
    expect(parseBoardKind(null)).toBeNull();
    expect(parseBoardKind("nope")).toBeNull();
  });
});

describe("screenBackground", () => {
  const board = { url: "board.png", veil: "transparent" };
  const slide = (kind: PrayerPoint["kind"]): PrayerPoint => ({
    number: "",
    text: "t",
    reference: "",
    verse: "",
    kind,
  });
  const lyricsBg = screenBackground(
    slide("lyrics"),
    false,
    board,
    DEFAULT_SETTINGS,
    {},
  );

  it("keeps a text slide's own background, also under the blackout", () => {
    expect(lyricsBg.url).not.toBeNull();
    expect(
      screenBackground(slide("lyrics"), true, board, DEFAULT_SETTINGS, {}),
    ).toEqual(lyricsBg);
  });

  it("shows the board for a blackout without text, else black", () => {
    expect(screenBackground(null, true, board, DEFAULT_SETTINGS, {})).toBe(
      board,
    );
    expect(screenBackground(null, false, board, DEFAULT_SETTINGS, {}).url).toBe(
      null,
    );
  });
});
