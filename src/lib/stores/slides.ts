import { derived, get } from "svelte/store";
import { images } from "$lib/stores/images";
import {
  currentImage,
  currentVideo,
  selectImage,
  selectVideo,
} from "$lib/stores/projection";

// The "Slides" list holds pictures and videos: a slide is known by its path,
// whichever of the two it is.

/** Projects a slide: its picture, or its video from the start. */
export function showSlide(path: string): Promise<void> {
  const video = get(images).find((slide) => slide.path === path)?.video;
  return video ? selectVideo(video) : selectImage(path);
}

/** The path of the slide on the projector, if what is there is one of them. */
export const liveSlidePath = derived(
  [images, currentImage, currentVideo],
  ([$images, $image, $video]) =>
    $image ??
    ($video
      ? ($images.find((slide) => slide.video === $video)?.path ?? null)
      : null),
);
