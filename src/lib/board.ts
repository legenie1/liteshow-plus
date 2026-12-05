import { resolveBackground, type Background } from "$lib/backgrounds";
import { KINDS, type SlideSettings } from "$lib/settings";
import type { PrayerPoint, SlideKind } from "$lib/types";
import type { Tab } from "$lib/stores/videos";

/**
 * The section the blackout takes its picture from: the tab the operator is on, as
 * far as it has a background of its own. Slides and videos have none, so the
 * blackout is plain black there.
 */
export function boardKindForTab(tab: Tab): SlideKind | null {
  switch (tab) {
    case "prayer":
    case "bible":
    case "dictionary":
    case "lyrics":
      return tab;
    default:
      return null;
  }
}

/** Reads the stored section; anything unknown is no section (plain black). */
export function parseBoardKind(raw: string | null): SlideKind | null {
  return KINDS.find((kind) => kind === raw) ?? null;
}

/** Nothing behind: plain black. */
const BLACK: Background = { url: null, veil: "transparent" };

/**
 * The picture behind the text on the projector, drawn apart from the text so a
 * new slide or the blackout only changes the text. A text slide keeps its own
 * background, also under the blackout (which then just clears the text); over a
 * picture or a video the blackout shows the section's board; else black.
 */
export function screenBackground(
  prayer: PrayerPoint | null,
  blackout: boolean,
  board: Background,
  settings: SlideSettings,
  urls: Record<string, string>,
): Background {
  if (prayer) {
    const kind = prayer.kind || "prayer";
    return resolveBackground(settings.backgrounds[kind], urls, kind);
  }
  return blackout ? board : BLACK;
}
