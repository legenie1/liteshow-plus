import {
  customName,
  DEFAULT_SETTINGS,
  type BackgroundId,
  type BuiltinBackgroundId,
} from "$lib/settings";
import type { SlideKind } from "$lib/types";
import green from "../assets/background.jpg";
import chalkboard from "../assets/scripture_bg.png";
import lyrics from "../assets/lyrics_bg.jpg";

export interface Background {
  /** `null` = plain black. */
  url: string | null;
  /** Darkening laid over the picture so white text stays readable. */
  veil: string;
}

export const BACKGROUND_INFO: Record<BuiltinBackgroundId, Background> = {
  // The bright rays need a light veil.
  green: { url: green, veil: "rgba(0, 12, 6, 0.32)" },
  // Already dark. Its logo sits in the top-right corner.
  chalkboard: { url: chalkboard, veil: "transparent" },
  // Deep red, with the church icons in the two bottom corners: no veil needed.
  lyrics: { url: lyrics, veil: "transparent" },
  black: { url: null, veil: "transparent" },
};

/** An unknown picture may be bright: darken it a little behind the text. */
const CUSTOM_VEIL = "rgba(0, 0, 0, 0.25)";

/**
 * The picture behind a kind of slide. `custom` holds the operator's pictures
 * already loaded; until one is there (or if its file is gone) the slide keeps the
 * default background of its kind.
 */
export function resolveBackground(
  id: BackgroundId,
  custom: Record<string, string>,
  kind: SlideKind,
): Background {
  const name = customName(id);
  if (name === null) return BACKGROUND_INFO[id as BuiltinBackgroundId];
  if (custom[name]) return { url: custom[name], veil: CUSTOM_VEIL };
  return BACKGROUND_INFO[
    DEFAULT_SETTINGS.backgrounds[kind] as BuiltinBackgroundId
  ];
}
