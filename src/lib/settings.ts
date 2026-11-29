import { DEFAULT_FOOTER } from "$lib/prayer";
import type { SlideKind } from "$lib/types";

export const KINDS: SlideKind[] = ["prayer", "bible", "dictionary", "lyrics"];

export const BACKGROUNDS = ["green", "chalkboard", "lyrics", "black"] as const;
export type BuiltinBackgroundId = (typeof BACKGROUNDS)[number];
/** A built-in picture, or one the operator added (named after its stored file). */
export type BackgroundId = BuiltinBackgroundId | `custom:${string}`;

const CUSTOM = "custom:";

export function customBackground(name: string): BackgroundId {
  return `${CUSTOM}${name}`;
}

/** The stored file behind an operator's background, `null` for a built-in one. */
export function customName(id: BackgroundId): string | null {
  return id.startsWith(CUSTOM) ? id.slice(CUSTOM.length) : null;
}

/** "1795000000000-sunday.png" is shown as "sunday". */
export function backgroundTitle(name: string): string {
  return name.replace(/^\d+-/, "").replace(/\.[^.]+$/, "");
}

function pickBackground(value: unknown, fallback: BackgroundId): BackgroundId {
  if (typeof value === "string" && value.startsWith(CUSTOM)) {
    const id = value as BackgroundId;
    if (customName(id)) return id;
  }
  return pick<BackgroundId>(BACKGROUNDS, value, fallback);
}

export const TEXT_SIZES = ["small", "normal", "large", "huge"] as const;
export type TextSize = (typeof TEXT_SIZES)[number];

export const LYRICS_ALIGNS = ["top", "center", "bottom"] as const;
export type LyricsAlign = (typeof LYRICS_ALIGNS)[number];

/** Multiplies the text sizes; a long text still shrinks to fit on top of it. */
export const TEXT_SCALE: Record<TextSize, number> = {
  small: 0.85,
  normal: 1,
  large: 1.2,
  huge: 1.4,
};

/** The slide transition: from an instant cut to a slow fade, in milliseconds, typed in seconds (tenths allowed). */
export const FADE_RANGE = {
  min: 0,
  max: 10000,
  step: 100,
  default: 1000,
} as const;

/** A duration kept inside the range, on tenths of a second. */
export function clampFade(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return FADE_RANGE.default;
  }
  const stepped = Math.round(value / FADE_RANGE.step) * FADE_RANGE.step;
  return Math.min(Math.max(stepped, FADE_RANGE.min), FADE_RANGE.max);
}

/**
 * Bumped when a default changes for people who never chose it. Settings are saved
 * in full from the first launch, so an old default can't be told from a choice:
 * a stored version below this one gets the new default back.
 */
export const SETTINGS_VERSION = 2;

export interface SlideSettings {
  version: number;
  backgrounds: Record<SlideKind, BackgroundId>;
  /** Whether the footer line is drawn under each kind of slide. */
  footers: Record<SlideKind, boolean>;
  /** Text between stars is drawn small and yellow. Empty = no footer at all. */
  footerText: string;
  bibleTextSize: TextSize;
  /** Where the lyrics sit on the slide, as in a word processor. */
  lyricsAlign: LyricsAlign;
  /** Same for the scriptures. "top" also keeps the bottom of the picture clear. */
  bibleAlign: LyricsAlign;
  /** How long a slide takes to fade in over the previous one; 0 = instant cut. */
  fadeMs: number;
}

export const DEFAULT_SETTINGS: SlideSettings = {
  version: SETTINGS_VERSION,
  backgrounds: {
    prayer: "green",
    bible: "chalkboard",
    dictionary: "green",
    lyrics: "lyrics",
  },
  footers: { prayer: true, bible: false, dictionary: true, lyrics: true },
  footerText: DEFAULT_FOOTER,
  bibleTextSize: "normal",
  lyricsAlign: "center",
  bibleAlign: "center",
  fadeMs: FADE_RANGE.default,
};

function pick<T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: T,
): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

/**
 * Reads the stored settings. Anything missing or unknown (an older version, a
 * hand-edited value) falls back to the default instead of breaking the slides.
 */
export function parseSettings(raw: string | null): SlideSettings {
  let data: Record<string, Record<string, unknown>> & {
    bibleTextSize?: unknown;
    lyricsAlign?: unknown;
    bibleAlign?: unknown;
    fadeMs?: unknown;
    footerText?: unknown;
    version?: unknown;
  } = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === "object") data = parsed as typeof data;
  } catch {
    // Corrupt value: start again from the defaults.
  }
  const settings = structuredClone(DEFAULT_SETTINGS);
  for (const kind of KINDS) {
    settings.backgrounds[kind] = pickBackground(
      data.backgrounds?.[kind],
      settings.backgrounds[kind],
    );
    const footer = data.footers?.[kind];
    if (typeof footer === "boolean") settings.footers[kind] = footer;
  }
  // Version 1 saved the old lyrics default (green) as if it were a choice.
  if (data.version !== SETTINGS_VERSION) {
    settings.backgrounds.lyrics = DEFAULT_SETTINGS.backgrounds.lyrics;
  }
  // An empty text is a valid choice.
  if (typeof data.footerText === "string") {
    settings.footerText = data.footerText;
  }
  settings.bibleTextSize = pick(
    TEXT_SIZES,
    data.bibleTextSize,
    settings.bibleTextSize,
  );
  settings.lyricsAlign = pick(
    LYRICS_ALIGNS,
    data.lyricsAlign,
    settings.lyricsAlign,
  );
  settings.bibleAlign = pick(
    LYRICS_ALIGNS,
    data.bibleAlign,
    settings.bibleAlign,
  );
  settings.fadeMs = clampFade(data.fadeMs);
  return settings;
}
