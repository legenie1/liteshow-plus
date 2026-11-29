import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { writable } from "svelte/store";
import { customBackground, customName, KINDS } from "$lib/settings";
import {
  forgetBackground,
  setBackground,
  slideSettings,
} from "$lib/stores/settings";
import type { SlideKind } from "$lib/types";

/** File names of the operator's backgrounds, oldest first. */
export const backgroundNames = writable<string[]>([]);

/** Name to `blob:` URL, for the pictures loaded in this window. */
export const backgroundUrls = writable<Record<string, string>>({});

const requested = new Map<string, Promise<void>>();

async function fetchBackground(name: string): Promise<void> {
  try {
    const bytes = await invoke<ArrayBuffer>("get_background", { name });
    const url = URL.createObjectURL(new Blob([bytes]));
    backgroundUrls.update((urls) => ({ ...urls, [name]: url }));
  } catch {
    // Missing file: the slide keeps its default background. Try again later.
    requested.delete(name);
  }
}

export function loadBackground(name: string): Promise<void> {
  let loading = requested.get(name);
  if (!loading) {
    loading = fetchBackground(name);
    requested.set(name, loading);
  }
  return loading;
}

export async function refreshBackgrounds(): Promise<void> {
  const names = await invoke<string[]>("list_backgrounds");
  backgroundNames.set(names);
  await Promise.all(names.map(loadBackground));
}

/** Asks for a picture with the native dialog and keeps a copy of it. */
export async function addBackground(): Promise<void> {
  const path = await open({
    filters: [{ name: "Images", extensions: ["jpg", "jpeg", "png", "webp"] }],
  });
  if (!path || Array.isArray(path)) return;
  await invoke<string>("add_background", { path });
  await refreshBackgrounds();
}

/** Turns a picture of the slide list into the background of these kinds. */
export async function useAsBackground(
  path: string,
  kinds: SlideKind[],
): Promise<void> {
  const name = await invoke<string>("add_background", { path });
  // Loaded first, so the slides go straight from the old picture to the new one.
  await loadBackground(name);
  for (const kind of kinds) setBackground(kind, customBackground(name));
  await refreshBackgrounds();
}

export async function removeBackground(name: string): Promise<void> {
  await invoke("remove_background", { name });
  forgetBackground(customBackground(name));
  await refreshBackgrounds();
}

// Both windows: load a picture as soon as a setting points to it, so it is ready
// before the slide is shown. The projector learns of a new one this way.
slideSettings.subscribe((settings) => {
  for (const kind of KINDS) {
    const name = customName(settings.backgrounds[kind]);
    if (name !== null) void loadBackground(name);
  }
});
