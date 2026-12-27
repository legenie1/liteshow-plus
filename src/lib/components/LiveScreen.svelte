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
  <!-- The margins of the text slides, the only thing drawn here. -->
  <div
    class="frame"
    style:top={`${$slideSettings.textMargin.top}%`}
    style:bottom={`${$slideSettings.textMargin.bottom}%`}
    style:left={`${$slideSettings.textMargin.left}%`}
    style:right={`${$slideSettings.textMargin.right}%`}
  >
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
          <div class="slide-box">
            <PrayerSlide prayer={$currentPrayer} bare />
          </div>
        {:else}
          <div class="message">
            {$currentImage || $currentVideo ? $t("liveOther") : $t("liveNone")}
          </div>
        {/if}
      </div>
    {/key}
  </div>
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

  .frame {
    position: absolute;
    container-type: size;
  }

  /* 16:9 and centred, as on the projector. */
  .slide-box {
    position: absolute;
    top: 50%;
    left: 50%;
    translate: -50% -50%;
    width: min(100cqw, calc(100cqh * 16 / 9));
  }

  .layer {
    position: absolute;
    inset: 0;
  }

  /* Stretched, never cropped: the whole picture (its corner logo, its icons)
     stays in view on a 4:3 projector or between uneven margins. */
  .backdrop {
    background: #000 center / 100% 100% no-repeat;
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
