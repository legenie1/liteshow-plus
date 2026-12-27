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

export const LYRICS_ALIGNS = ["top", "center", "bottom"] as const;
export type LyricsAlign = (typeof LYRICS_ALIGNS)[number];

/**
 * The size of a verse, in points on a 16:9 slide as in PowerPoint or EasyWorship
 * (960 pt wide), so it reads the same on any projector. A passage too long for
 * the chosen size still shrinks to fit rather than being cut off.
 */
export const BIBLE_FONT_RANGE = {
  min: 12,
  max: 120,
  default: 30,
} as const;

/** The old size buttons, read once so a stored choice keeps its size. */
const OLD_TEXT_SIZES: Record<string, number> = {
  small: 26,
  normal: 30,
  large: 36,
  huge: 42,
};

/** A verse size kept inside the range, in whole points. */
export function clampBibleFont(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return BIBLE_FONT_RANGE.default;
  }
  return Math.min(
    Math.max(Math.round(value), BIBLE_FONT_RANGE.min),
    BIBLE_FONT_RANGE.max,
  );
}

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

export const SIDES = ["top", "bottom", "left", "right"] as const;
export type Side = (typeof SIDES)[number];
/** A space kept free on each side, in percent. */
export type Insets = Record<Side, number>;

/** How far each kind of margin can go, in percent. */
export const INSET_MAX = {
  slideMargin: 20,
  videoMargin: 20,
  textMargin: 20,
  textPadding: 15,
} as const;
export type InsetKind = keyof typeof INSET_MAX;

const NO_INSETS: Insets = { top: 0, bottom: 0, left: 0, right: 0 };

/** A margin kept inside its range, on halves of a percent. */
export function clampInset(kind: InsetKind, value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return 0;
  return Math.min(Math.max(Math.round(value * 2) / 2, 0), INSET_MAX[kind]);
}

/** The margin of what is on the projector. A blackout shows a text background. */
export function screenMarginFor(
  settings: Pick<SlideSettings, "slideMargin" | "videoMargin" | "textMargin">,
  shown: { blackout: boolean; video: boolean; image: boolean },
): Insets {
  if (!shown.blackout && shown.video) return settings.videoMargin;
  if (!shown.blackout && shown.image) return settings.slideMargin;
  return settings.textMargin;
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
  /** Verse size in points (see BIBLE_FONT_RANGE). */
  bibleFontSize: number;
  /** Where the lyrics sit on the slide, as in a word processor. */
  lyricsAlign: LyricsAlign;
  /** Same for the scriptures. "top" also keeps the bottom of the picture clear. */
  bibleAlign: LyricsAlign;
  /** How long a slide takes to fade in over the previous one; 0 = instant cut. */
  fadeMs: number;
  /**
   * Each shrinks what is projected, for a projector that overshoots its screen:
   * the slides' pictures, the videos, the text slides with their background.
   * Percent of the screen's height (top, bottom) or width (left, right).
   */
  slideMargin: Insets;
  videoMargin: Insets;
  textMargin: Insets;
  /** Pushes the text further in, the background staying put. Same units. */
  textPadding: Insets;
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
  bibleFontSize: BIBLE_FONT_RANGE.default,
  lyricsAlign: "center",
  bibleAlign: "center",
  fadeMs: FADE_RANGE.default,
  slideMargin: { ...NO_INSETS },
  videoMargin: { ...NO_INSETS },
  textMargin: { ...NO_INSETS },
  textPadding: { ...NO_INSETS },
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
    bibleFontSize?: unknown;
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
  settings.bibleFontSize =
    data.bibleFontSize !== undefined
      ? clampBibleFont(data.bibleFontSize)
      : (OLD_TEXT_SIZES[String(data.bibleTextSize)] ??
        BIBLE_FONT_RANGE.default);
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
  for (const inset of Object.keys(INSET_MAX) as InsetKind[]) {
    // One margin used to serve all three kinds of content.
    const stored =
      data[inset] ?? (inset === "textPadding" ? undefined : data.screenMargin);
    for (const side of SIDES) {
      settings[inset][side] = clampInset(inset, stored?.[side]);
    }
  }
  return settings;
}
