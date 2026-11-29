import { derived, writable } from "svelte/store";
import { resolveBackground } from "$lib/backgrounds";
import { parseBoardKind } from "$lib/board";
import { customName } from "$lib/settings";
import { backgroundUrls } from "$lib/stores/backgrounds";
import { slideSettings } from "$lib/stores/settings";
import type { SlideKind } from "$lib/types";

const KEY = "liteshow.boardKind";

function read(): SlideKind | null {
  try {
    return parseBoardKind(localStorage.getItem(KEY));
  } catch {
    return null;
  }
}

/**
 * The section whose background the blackout shows. Only the control window sets
 * it (from the tab it is on); the projection window reads it, through the same
 * `localStorage` and `storage` event as the slide settings.
 */
export const boardKind = writable<SlideKind | null>(read());

export function setBoardKind(kind: SlideKind | null): void {
  boardKind.set(kind);
  try {
    localStorage.setItem(KEY, kind ?? "");
  } catch {
    // Same acceptable degradation as the remembered monitor.
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === KEY) boardKind.set(parseBoardKind(event.newValue));
  });
}

/** The picture of the blackout: that section's background, or plain black. */
export const board = derived(
  [boardKind, slideSettings, backgroundUrls],
  ([kind, settings, urls]) => {
    if (!kind) return { url: null, veil: "transparent" };
    const id = settings.backgrounds[kind];
    const background = resolveBackground(id, urls, kind);
    // Nothing is written on it: the operator's own picture is shown as it is.
    return customName(id) !== null
      ? { ...background, veil: "transparent" }
      : background;
  },
);
