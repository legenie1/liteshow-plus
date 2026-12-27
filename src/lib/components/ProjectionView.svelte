<script lang="ts">
  import { screenMarginFor } from "$lib/settings";
  import { untrack } from "svelte";
  import { fade } from "svelte/transition";
  import { convertFileSrc, invoke } from "@tauri-apps/api/core";
  import { emit, listen } from "@tauri-apps/api/event";
  import { fadeMs, slideKey } from "$lib/fade";
  import { board } from "$lib/stores/board";
  import { backgroundUrls } from "$lib/stores/backgrounds";
  import { screenBackground } from "$lib/board";
  import { slideSettings } from "$lib/stores/settings";
  import { t } from "$lib/i18n";
  import PrayerSlide from "$lib/components/PrayerSlide.svelte";
  import type { PrayerPoint, ProjectionState } from "$lib/types";
  import type { VideoProgress, VideoSection } from "$lib/video";

  let imagePath = $state<string | null>(null);
  let blackout = $state(false);
  let imageUrl = $state<string | null>(null);
  let videoName = $state<string | null>(null);
  let videoSerial = $state(0);
  let videoLoop = $state(false);
  let videoMuted = $state(false);
  // A part of the video that plays again and again, set from the control window.
  let section = $state<VideoSection | null>(null);
  let prayer = $state<PrayerPoint | null>(null);
  // The picture behind the text, drawn on its own layer: changing slides or the
  // blackout only fades the text, the picture stays put.
  const backdrop = $derived(
    screenBackground(prayer, blackout, $board, $slideSettings, $backgroundUrls),
  );
  let videoEl = $state<HTMLVideoElement>();
  let error = $state<string | null>(null);
  let videoError = $state(false);

  function applyState(state: ProjectionState) {
    // Another video, or the same one started over: the loop does not carry over.
    if (state.video !== videoName || state.videoSerial !== videoSerial) {
      section = null;
    }
    blackout = state.blackout;
    imagePath = state.image;
    videoName = state.video;
    videoSerial = state.videoSerial;
    videoLoop = state.videoLoop;
    videoMuted = state.videoMuted;
    prayer = state.prayer;
    videoError = false;
  }

  $effect(() => {
    let cancelled = false;

    invoke<ProjectionState>("get_projection_state")
      .then((state) => {
        if (!cancelled) applyState(state);
      })
      .catch((err) => {
        if (!cancelled) error = String(err);
      });

    const unlisten = listen<ProjectionState>("projection-changed", (event) => {
      applyState(event.payload);
    }).catch((err) => {
      if (!cancelled) error = String(err);
      return () => {};
    });

    return () => {
      cancelled = true;
      unlisten.then((fn) => fn());
    };
  });

  $effect(() => {
    const unlisten = listen<string>("video-control", () => {
      if (!videoEl) return;
      if (videoEl.paused) void videoEl.play().catch(() => {});
      else videoEl.pause();
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  });

  $effect(() => {
    const unlisten = listen<number>("video-seek", (event) => {
      if (videoEl) videoEl.currentTime = event.payload;
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  });

  $effect(() => {
    const unlisten = listen<VideoSection | null>("video-section", (event) => {
      section = event.payload;
    });
    return () => {
      unlisten.then((fn) => fn());
    };
  });

  function loopSection() {
    if (!videoEl || !section || videoEl.paused) return;
    if (videoEl.currentTime >= section.end) videoEl.currentTime = section.start;
  }

  // `timeupdate` only fires four times a second: checked every frame instead, so the
  // jump back lands within a frame of the end marker.
  $effect(() => {
    if (!section || !videoEl) return;
    let frame = requestAnimationFrame(function tick() {
      loopSection();
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  });

  // A loop that runs to the very end of the video has no frame left to catch.
  function onEnded() {
    if (!videoEl || !section) return;
    videoEl.currentTime = section.start;
    void videoEl.play().catch(() => {});
  }

  // Tells the control window where the video is: it draws the preview and the
  // progress bar from this. `timeupdate` fires about four times a second.
  function reportProgress() {
    if (!videoEl || !videoName) return;
    const progress: VideoProgress = {
      name: videoName,
      time: videoEl.currentTime,
      duration: Number.isFinite(videoEl.duration) ? videoEl.duration : 0,
      paused: videoEl.paused,
    };
    void emit("video-progress", progress);
  }

  // The sound would keep going behind the blackout.
  $effect(() => {
    if (blackout) videoEl?.pause();
  });

  function showImage(url: string | null) {
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    imageUrl = url;
  }

  async function loadImage(path: string): Promise<string> {
    const bytes = await invoke<ArrayBuffer>("get_full_image", { path });
    const url = URL.createObjectURL(new Blob([bytes]));
    // Decode before swapping, so the previous slide stays up until this one is ready.
    const preload = new Image();
    preload.src = url;
    await preload.decode();
    return url;
  }

  $effect(() => {
    if (!imagePath) {
      untrack(() => showImage(null));
      return;
    }
    let cancelled = false;

    loadImage(imagePath)
      .then((url) => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        error = null;
        showImage(url);
      })
      .catch((err) => {
        if (!cancelled) error = String(err);
      });

    return () => {
      cancelled = true;
    };
  });

  const margin = $derived(
    screenMarginFor($slideSettings, {
      blackout,
      video: Boolean(videoName),
      image: !prayer && Boolean(imageUrl),
    }),
  );
</script>

<!-- Two layers: the background, then the text. The blackout clears the text and
     keeps the slide's background (or, over a picture or a video, shows the
     background of the section the operator is on). -->
<main class="projection">
  <!-- The part of the screen in use: the margins of the settings stay black, for
       a projector that overshoots its screen. -->
  <div
    class="frame"
    style:top={`${margin.top}%`}
    style:bottom={`${margin.bottom}%`}
    style:left={`${margin.left}%`}
    style:right={`${margin.right}%`}
  >
    <!-- The background: it fades only when the picture itself changes. -->
    {#key backdrop.url}
      {#if backdrop.url}
        <div
          class="backdrop"
          style:background-image={`url(${backdrop.url})`}
          in:fade|global={{ duration: fadeMs($slideSettings.fadeMs) }}
          out:fade|global={{ duration: fadeMs($slideSettings.fadeMs) }}
        ></div>
      {/if}
    {/key}
    <div
      class="veil"
      style:background-color={backdrop.url ? backdrop.veil : "transparent"}
      style:transition-duration={`${fadeMs($slideSettings.fadeMs)}ms`}
    ></div>

    {#if error}
      <p class="error">{error}</p>
    {:else if videoName && videoError}
      <p class="error">{$t("videoError")}</p>
    {:else if videoName}
      <!-- Re-created on every selection, so the same video starts over. -->
      {#key videoSerial}
        <video
          bind:this={videoEl}
          class:hidden={blackout}
          src={convertFileSrc(videoName, "lsvideo")}
          autoplay
          loop={videoLoop}
          muted={videoMuted}
          onerror={() => (videoError = true)}
          ontimeupdate={reportProgress}
          onplay={reportProgress}
          onpause={reportProgress}
          onended={onEnded}
          onseeked={reportProgress}
          onloadedmetadata={reportProgress}
        ></video>
      {/key}
    {:else if prayer && !blackout}
      <!-- Only the text fades: the new one in over the old one, on the same picture. -->
      {#key slideKey(prayer)}
        <div
          class="prayer-frame"
          in:fade|global={{ duration: fadeMs($slideSettings.fadeMs) }}
          out:fade|global={{ duration: fadeMs($slideSettings.fadeMs) }}
        >
          <PrayerSlide {prayer} bare />
        </div>
      {/key}
    {:else if !blackout && imageUrl}
      <img src={imageUrl} alt="" />
    {/if}
  </div>
</main>

<style>
  .projection {
    position: fixed;
    inset: 0;
    background: #000;
  }

  .frame {
    position: absolute;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    container-type: size;
  }

  .backdrop,
  .veil {
    position: absolute;
    inset: 0;
  }

  /* Stretched, never cropped: the whole picture (its corner logo, its icons)
     stays in view on a 4:3 projector or between uneven margins. */
  .backdrop {
    background: #000 center / 100% 100% no-repeat;
  }

  /* A custom picture's veil comes and goes with the text, smoothly. */
  .veil {
    transition-property: background-color;
  }

  /* Pictures and videos sit above the background layers. */
  .projection img,
  .projection video {
    position: relative;
  }

  .projection img,
  .projection video {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  /* The slide is 16:9: letterboxed on any other screen shape. */
  .prayer-frame {
    /* Centred on its own, so the slide fading out and the one fading in overlap
       instead of sitting side by side. */
    position: absolute;
    top: 50%;
    left: 50%;
    translate: -50% -50%;
    width: min(100cqw, calc(100cqh * 16 / 9));
  }

  .projection video.hidden {
    visibility: hidden;
  }

  .error {
    color: #ff6b6b;
    font-family: monospace;
    padding: 1rem;
    text-align: center;
  }
</style>
