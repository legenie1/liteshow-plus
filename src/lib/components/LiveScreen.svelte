<script lang="ts">
  import { fade } from "svelte/transition";
  import { fadeMs, slideKey } from "$lib/fade";
  import { screenBackground } from "$lib/board";
  import { slideSettings } from "$lib/stores/settings";
  import { board } from "$lib/stores/board";
  import { backgroundUrls } from "$lib/stores/backgrounds";
  import {
    currentImage,
    currentPrayer,
    currentVideo,
    isBlackout,
  } from "$lib/stores/projection";
  import { t } from "$lib/i18n";
  import PrayerSlide from "$lib/components/PrayerSlide.svelte";

  // What the projector shows right now, drawn the way the projector draws it: the
  // background on its own layer, the text above it. Changing slides or the
  // blackout only fades the text. A picture or a video is not redrawn here: the
  // box just says one is on screen.
  const backdrop = $derived(
    screenBackground(
      $currentPrayer,
      $isBlackout,
      $board,
      $slideSettings,
      $backgroundUrls,
    ),
  );
  const key = $derived(
    $isBlackout
      ? "blackout"
      : $currentPrayer
        ? slideKey($currentPrayer)
        : $currentImage || $currentVideo
          ? "other"
          : "none",
  );
  const duration = $derived(fadeMs($slideSettings.fadeMs));
</script>

<div class="screen">
  {#key backdrop.url}
    {#if backdrop.url}
      <div
        class="layer backdrop"
        style:background-image={`url(${backdrop.url})`}
        in:fade|global={{ duration }}
        out:fade|global={{ duration }}
      ></div>
    {/if}
  {/key}
  <div
    class="layer veil"
    style:background-color={backdrop.url ? backdrop.veil : "transparent"}
    style:transition-duration={`${duration}ms`}
  ></div>

  {#key key}
    <div
      class="layer"
      in:fade|global={{ duration }}
      out:fade|global={{ duration }}
    >
      {#if $isBlackout}
        <!-- Nothing written: just the background underneath. -->
      {:else if $currentPrayer}
        <PrayerSlide prayer={$currentPrayer} bare />
      {:else}
        <div class="message">
          {$currentImage || $currentVideo ? $t("liveOther") : $t("liveNone")}
        </div>
      {/if}
    </div>
  {/key}
</div>

<style>
  /* A 16:9 box; the layers inside overlap, so the old text and the new one
     fade over the same background. */
  .screen {
    position: relative;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: 4px;
    background: #000;
  }

  .layer {
    position: absolute;
    inset: 0;
  }

  .backdrop {
    background: #000 center / cover no-repeat;
  }

  .veil {
    transition-property: background-color;
  }

  /* Nothing to draw on the projector: says why. */
  .message {
    display: grid;
    place-items: center;
    height: 100%;
    color: var(--muted);
    font-size: 0.8rem;
  }
</style>
