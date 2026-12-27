import type { ImageFile, VideoFile } from "$lib/types";

/**
 * Resolves the path to select after a `delta` step (±1) from the currently
 * projected image. Clamps at the list bounds instead of wrapping, and starts
 * from the first image when nothing is selected yet.
 */
export function stepImagePath(
  images: ImageFile[],
  currentPath: string | null,
  delta: number,
  removedAt?: number,
): string | null {
  return step(images, (image) => image.path, currentPath, delta, removedAt);
}

/** Same as `stepImagePath`, for the "Vidéos" tab (videos are identified by name). */
export function stepVideoName(
  videos: VideoFile[],
  currentName: string | null,
  delta: number,
  removedAt?: number,
): string | null {
  return step(videos, (video) => video.name, currentName, delta, removedAt);
}

function step<T>(
  items: T[],
  key: (item: T) => string,
  current: string | null,
  delta: number,
  removedAt?: number,
): string | null {
  if (items.length === 0) return null;

  const currentIndex = items.findIndex((item) => key(item) === current);
  let nextIndex = 0;
  if (currentIndex !== -1) nextIndex = currentIndex + delta;
  // The current item was removed from the list: its neighbours are now around
  // the place it left.
  else if (removedAt !== undefined) {
    nextIndex = delta > 0 ? removedAt : removedAt - 1;
  }

  return key(items[Math.min(Math.max(nextIndex, 0), items.length - 1)]);
}
