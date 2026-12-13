import { writable } from "svelte/store";
import {
  clampBibleFont,
  clampFade,
  clampInset,
  DEFAULT_SETTINGS,
  KINDS,
  parseSettings,
  type BackgroundId,
  type InsetKind,
  type Side,
  type LyricsAlign,
  type SlideSettings,
} from "$lib/settings";
import type { SlideKind } from "$lib/types";

const KEY = "liteshow.slideSettings";

// Where the Prayer tab used to keep the footer text.
const LEGACY_FOOTER_KEY = "liteshow.prayerFooter";

function read(): SlideSettings {
  try {
    const raw = localStorage.getItem(KEY);
    const settings = parseSettings(raw);
    if (raw === null) {
      const legacy = localStorage.getItem(LEGACY_FOOTER_KEY);
      if (legacy !== null) settings.footerText = legacy;
    }
    return settings;
  } catch {
    return parseSettings(null);
  }
}

/**
 * Shared by the control and the projection windows: both draw slides, and both
 * read the same `localStorage`, so a change shows on the projector at once.
 */
export const slideSettings = writable<SlideSettings>(read());

slideSettings.subscribe((settings) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    // Same acceptable degradation as the remembered monitor.
  }
});

// The other window wrote a change: adopt it. Writing the same text back is not
// announced a second time by the browser, so there is no loop.
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === KEY) slideSettings.set(parseSettings(event.newValue));
  });
}

export function setBackground(kind: SlideKind, id: BackgroundId): void {
  slideSettings.update((s) => ({
    ...s,
    backgrounds: { ...s.backgrounds, [kind]: id },
  }));
}

export function setAllBackgrounds(id: BackgroundId): void {
  for (const kind of KINDS) setBackground(kind, id);
}

/** A removed picture: the slides that used it go back to their default. */
export function forgetBackground(id: BackgroundId): void {
  slideSettings.update((s) => {
    const backgrounds = { ...s.backgrounds };
    for (const kind of KINDS) {
      if (backgrounds[kind] === id) {
        backgrounds[kind] = DEFAULT_SETTINGS.backgrounds[kind];
      }
    }
    return { ...s, backgrounds };
  });
}

export function setFooter(kind: SlideKind, shown: boolean): void {
  slideSettings.update((s) => ({
    ...s,
    footers: { ...s.footers, [kind]: shown },
  }));
}

export function setFooterText(text: string): void {
  slideSettings.update((s) => ({ ...s, footerText: text }));
}

export function setBibleAlign(align: LyricsAlign): void {
  slideSettings.update((s) => ({ ...s, bibleAlign: align }));
}

export function setLyricsAlign(align: LyricsAlign): void {
  slideSettings.update((s) => ({ ...s, lyricsAlign: align }));
}

export function setFadeMs(ms: number): void {
  slideSettings.update((s) => ({ ...s, fadeMs: clampFade(ms) }));
}

export function setBibleFontSize(points: number): void {
  slideSettings.update((s) => ({
    ...s,
    bibleFontSize: clampBibleFont(points),
  }));
}

export function setInset(kind: InsetKind, side: Side, percent: number): void {
  slideSettings.update((s) => ({
    ...s,
    [kind]: { ...s[kind], [side]: clampInset(kind, percent) },
  }));
}
