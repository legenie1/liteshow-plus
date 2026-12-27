<script lang="ts">
  import { onMount } from "svelte";
  import { get } from "svelte/store";
  import { images } from "$lib/stores/images";
  import { activeTab, previewVideo, videos } from "$lib/stores/videos";
  import {
    currentVideo,
    resumeImage,
    clearSection,
    markSectionEnd,
    markSectionStart,
    seekVideo,
    selectVideo,
    toggleBlackout,
    toggleVideoLoop,
    toggleVideoMute,
    toggleVideoPlayback,
    videoProgress,
  } from "$lib/stores/projection";
  import { showTheme } from "$lib/stores/theme";
  import { liveSlidePath, showSlide } from "$lib/stores/slides";
  import { removedSlot } from "$lib/stores/media";
  import { stepImagePath, stepVideoName } from "$lib/keyboard-nav";
  import { isSlideVideo, jumpTarget } from "$lib/video";
  import { shortcutsOpen } from "$lib/stores/shortcuts";
  import type { Tab } from "$lib/stores/videos";

  function removedAt(key: string | null): number | undefined {
    const slot = get(removedSlot);
    if (!slot) return undefined;
    // A removed video still on the projector has no place in the list to name it.
    const onAir = key === null && slot.video === get(currentVideo);
    return slot.key === key || (onAir && slot.video) ? slot.index : undefined;
  }

  function step(delta: number) {
    if (["prayer", "bible", "dictionary", "lyrics"].includes(get(activeTab)))
      return;
    if (get(activeTab) === "videos") {
      // Arrows move the preview. Only Enter (or a double-click) projects.
      const from = get(previewVideo) ?? get(currentVideo);
      const nextName = stepVideoName(get(videos), from, delta, removedAt(from));
      if (nextName) previewVideo.set(nextName);
      return;
    }
    const from = get(resumeImage) ?? get(liveSlidePath);
    const nextPath = stepImagePath(get(images), from, delta, removedAt(from));
    if (nextPath) showSlide(nextPath);
  }

  const TABS: Tab[] = [
    "slides",
    "videos",
    "prayer",
    "bible",
    "dictionary",
    "lyrics",
  ];

  // The video keys work in the "Videos" tab, and in "Slides" while one of its
  // videos is on the projector.
  function videoKeys(): boolean {
    if (get(activeTab) === "videos") return true;
    return get(activeTab) === "slides" && isSlideVideo(get(currentVideo));
  }

  function seekBy(delta: number) {
    const progress = get(videoProgress);
    if (!progress || progress.name !== get(currentVideo)) return;
    void seekVideo(jumpTarget(progress.time, delta, progress.duration));
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === "Escape" && get(shortcutsOpen)) {
      event.preventDefault();
      shortcutsOpen.set(false);
      return;
    }

    // Ctrl+1…6 switches tab, even from a text field.
    if (event.ctrlKey && !event.altKey && /^[1-6]$/.test(event.key)) {
      event.preventDefault();
      activeTab.set(TABS[Number(event.key) - 1]);
      return;
    }

    if (event.key === "F1") {
      event.preventDefault();
      shortcutsOpen.update((open) => !open);
      return;
    }

    if (
      event.target instanceof HTMLInputElement ||
      event.target instanceof HTMLTextAreaElement ||
      event.target instanceof HTMLSelectElement
    ) {
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.shiftKey && videoKeys()) {
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        seekBy(event.key === "ArrowLeft" ? -5 : 5);
        return;
      }
    }

    switch (event.key) {
      case "?":
        event.preventDefault();
        shortcutsOpen.update((open) => !open);
        break;
      case "0":
      case "Home":
        if (!videoKeys()) break;
        event.preventDefault();
        void seekVideo(0);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        event.preventDefault();
        step(-1);
        break;
      case "ArrowDown":
      case "ArrowRight":
        event.preventDefault();
        step(1);
        break;
      case " ":
        event.preventDefault();
        if (videoKeys()) toggleVideoPlayback();
        break;
      case "l":
      case "L":
        event.preventDefault();
        if (videoKeys()) toggleVideoLoop();
        break;
      case "m":
      case "M":
        event.preventDefault();
        if (videoKeys()) toggleVideoMute();
        break;
      case "i":
      case "I":
        if (!videoKeys()) break;
        event.preventDefault();
        void markSectionStart();
        break;
      case "o":
      case "O":
        if (!videoKeys()) break;
        event.preventDefault();
        void markSectionEnd();
        break;
      case "x":
      case "X":
        if (!videoKeys()) break;
        event.preventDefault();
        void clearSection();
        break;
      case "Enter": {
        const name = get(previewVideo);
        if (get(activeTab) !== "videos" || !name) break;
        event.preventDefault();
        void selectVideo(name);
        break;
      }
      // C as in "Clear", the button's name. B, the key it had before, still
      // works for hands used to it.
      case "c":
      case "C":
      case "b":
      case "B":
        event.preventDefault();
        toggleBlackout();
        break;
      case "t":
      case "T":
        event.preventDefault();
        showTheme();
        break;
    }
  }

  // A button fires its click on Space release: keep that from re-selecting a video.
  function onKeyup(event: KeyboardEvent) {
    if (event.key === " ") event.preventDefault();
  }

  onMount(() => {
    window.addEventListener("keydown", onKeydown);
    window.addEventListener("keyup", onKeyup);
    return () => {
      window.removeEventListener("keydown", onKeydown);
      window.removeEventListener("keyup", onKeyup);
    };
  });
</script>
