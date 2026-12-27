import { get, writable } from "svelte/store";
import { images } from "$lib/stores/images";
import { previewVideo, videos } from "$lib/stores/videos";
import { themeImage } from "$lib/stores/theme";
import { resumeImage } from "$lib/stores/projection";
import { moveIndex } from "$lib/reorder";

// Removing and reordering the slides and videos lists. Only the lists change:
// files stay on disk, and what is on the projector stays there.

/** Where the last removed item was, so the arrows carry on from there. */
export const removedSlot = writable<{
  key: string;
  index: number;
  /** For a video among the slides: the name it is served under. */
  video?: string;
} | null>(null);

export function removeImage(path: string): void {
  const index = get(images).findIndex((image) => image.path === path);
  if (index < 0) return;
  removedSlot.set({ key: path, index, video: get(images)[index].video });
  images.update((list) => list.filter((image) => image.path !== path));
  // Not forgotten in storage: listing the folder again brings both back.
  if (get(themeImage) === path) themeImage.set(null);
  if (get(resumeImage) === path) resumeImage.set(null);
}

export function removeVideo(name: string): void {
  const index = get(videos).findIndex((video) => video.name === name);
  if (index < 0) return;
  removedSlot.set({ key: name, index });
  videos.update((list) => list.filter((video) => video.name !== name));
  if (get(previewVideo) === name) previewVideo.set(null);
}

export function moveImage(from: number, to: number): void {
  images.update((list) => moveIndex(list, from, to));
}

export function moveVideo(from: number, to: number): void {
  videos.update((list) => moveIndex(list, from, to));
}
