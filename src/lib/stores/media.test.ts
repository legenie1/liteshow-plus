import { get } from "svelte/store";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn() }));
vi.mock("@tauri-apps/api/event", () => ({ emit: vi.fn() }));

import { images } from "./images";
import { previewVideo, videos } from "./videos";
import { themeImage } from "./theme";
import { moveImage, removedSlot, removeImage, removeVideo } from "./media";

const slides = () => get(images).map((image) => image.path);

describe("media lists", () => {
  beforeEach(() => {
    images.set(["a", "b", "c"].map((path) => ({ name: path, path })));
    videos.set([{ name: "v.mp4" }]);
  });

  it("removes a slide, its theme mark and remembers its place", () => {
    themeImage.set("b");
    removeImage("b");
    expect(slides()).toEqual(["a", "c"]);
    expect(get(themeImage)).toBeNull();
    expect(get(removedSlot)).toEqual({ key: "b", index: 1 });
  });

  it("removes a video from the list and the preview", () => {
    previewVideo.set("v.mp4");
    removeVideo("v.mp4");
    expect(get(videos)).toEqual([]);
    expect(get(previewVideo)).toBeNull();
  });

  it("reorders the slides", () => {
    moveImage(2, 0);
    expect(slides()).toEqual(["c", "a", "b"]);
  });
});
