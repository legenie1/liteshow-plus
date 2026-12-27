<script lang="ts">
  import {
    currentVideo,
    seekVideo,
    toggleVideoLoop,
    toggleVideoMute,
    toggleVideoPlayback,
    videoLoop,
    videoMuted,
    videoProgress,
  } from "$lib/stores/projection";
  import { formatTime } from "$lib/video";
  import { t } from "$lib/i18n";

  // The controls of the video on the projector, along the bottom of its tile.
  let scrubbing = $state(false);
  let scrubTime = $state(0);

  // Progress of another video (the previous one, still in flight) is ignored.
  const progress = $derived(
    $videoProgress?.name === $currentVideo ? $videoProgress : null,
  );
  const duration = $derived(progress?.duration ?? 0);
  const time = $derived(scrubbing ? scrubTime : (progress?.time ?? 0));
  // Nothing reported yet: the video is starting.
  const paused = $derived(progress?.paused ?? false);

  function scrub(event: Event) {
    scrubbing = true;
    scrubTime = Number((event.currentTarget as HTMLInputElement).value);
    void seekVideo(scrubTime);
  }

  // Keeping the focus would take the keyboard shortcuts away (Space, arrows).
  function release(event: Event) {
    scrubbing = false;
    (event.currentTarget as HTMLElement).blur();
  }

  function then(action: () => unknown) {
    return (event: MouseEvent) => {
      void action();
      (event.currentTarget as HTMLElement).blur();
    };
  }
</script>

<div class="bar" data-nodrag>
  <button
    aria-label={paused ? $t("videoPlay") : $t("videoPause")}
    title="{paused ? $t('videoPlay') : $t('videoPause')} (Space)"
    onclick={then(toggleVideoPlayback)}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {#if paused}
        <path class="fill" d="M8 5l11 7-11 7z" />
      {:else}
        <path class="fill" d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" />
      {/if}
    </svg>
  </button>
  <input
    type="range"
    min="0"
    max={duration || 1}
    step="0.1"
    value={time}
    disabled={duration === 0}
    aria-label={$t("videoProgress")}
    style:--done="{duration > 0 ? (time / duration) * 100 : 0}%"
    oninput={scrub}
    onchange={release}
    onpointerup={release}
    onpointercancel={release}
  />
  <span class="time">-{formatTime(Math.max(duration - time, 0))}</span>
  <button
    class:on={$videoMuted}
    aria-pressed={$videoMuted}
    aria-label={$t("mute")}
    title="{$t('muteTitle')} (M)"
    onclick={then(toggleVideoMute)}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path class="fill" d="M4 9h4l5-4v14l-5-4H4z" />
      {#if $videoMuted}
        <path d="M16 9.5l5 5m0-5l-5 5" />
      {:else}
        <path d="M16 9a4.5 4.5 0 010 6m2.5-8.5a8 8 0 010 11" />
      {/if}
    </svg>
  </button>
  <button
    class:on={$videoLoop}
    aria-pressed={$videoLoop}
    aria-label={$t("loop")}
    title="{$t('loopTitle')} (L)"
    onclick={then(toggleVideoLoop)}
  >
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M17 3l3 3-3 3M20 6H9a5 5 0 00-5 5m3 10l-3-3 3-3m-3 3h11a5 5 0 005-5"
      />
    </svg>
  </button>
</div>

<style>
  .bar {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    width: 100%;
    padding: 0.25rem 0.35rem;
    background: rgba(0, 0, 0, 0.75);
    color: #fff;
    cursor: default;
  }

  button {
    display: grid;
    flex: none;
    place-items: center;
    width: 1.75rem;
    height: 1.75rem;
    padding: 0;
    border: none;
    border-radius: 5px;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  button:hover {
    background: rgba(255, 255, 255, 0.16);
  }

  button.on {
    background: color-mix(in srgb, var(--accent) 35%, transparent);
    color: var(--accent);
  }

  svg {
    width: 1rem;
    height: 1rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  svg .fill {
    fill: currentColor;
    stroke: none;
  }

  /* A thin track, filled up to where the video is. */
  input {
    flex: 1;
    min-width: 0;
    height: 1rem;
    margin: 0 0.15rem;
    background: transparent;
    appearance: none;
    cursor: pointer;
  }

  input::-webkit-slider-runnable-track {
    height: 4px;
    border-radius: 2px;
    background: linear-gradient(
      to right,
      var(--accent) var(--done),
      rgba(255, 255, 255, 0.3) var(--done)
    );
  }

  input::-webkit-slider-thumb {
    width: 10px;
    height: 10px;
    margin-top: -3px;
    border-radius: 50%;
    background: #fff;
    appearance: none;
  }

  .time {
    flex: none;
    font-size: 0.7rem;
    font-variant-numeric: tabular-nums;
  }
</style>
