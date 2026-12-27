<script lang="ts">
  import { convertFileSrc, invoke } from "@tauri-apps/api/core";
  import { enqueue } from "$lib/task-queue";
  import { t } from "$lib/i18n";
  import TileTransport from "$lib/components/TileTransport.svelte";
  import type { ImageFile } from "$lib/types";

  interface Props {
    image: ImageFile;
    selected: boolean;
    isTheme: boolean;
    onselect: () => void;
    ontheme: () => void;
    onremove: () => void;
    /** This slide is the video on the projector. */
    onair: boolean;
    /** Right click (or the menu key): opens the "set as background" menu. */
    onmenu: (event: MouseEvent) => void;
  }

  const {
    image,
    selected,
    isTheme,
    onselect,
    ontheme,
    onremove,
    onmenu,
    onair,
  }: Props = $props();

  let button = $state<HTMLButtonElement>();
  let visible = $state(false);
  let thumbnail = $state<string | null>(null);
  // Derived, so the effects below only re-run when the value really changes:
  // reordering or removing a slide hands every tile its props again, and reading
  // them directly reloaded all the thumbnails (the whole grid flashed).
  const path = $derived(image.path);
  const isSelected = $derived(selected);

  $effect(() => {
    if (!button) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          visible = true;
          observer.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    observer.observe(button);
    return () => observer.disconnect();
  });

  $effect(() => {
    if (!visible || image.video) return;
    let cancelled = false;
    const source = path;
    thumbnail = null;

    enqueue(async () => {
      if (cancelled) return;
      const dataUri = await invoke<string>("get_thumbnail", { path: source });
      if (!cancelled) thumbnail = dataUri;
    }).catch(() => {
      // A single unreadable/corrupt file shouldn't break the rest of the list.
    });

    return () => {
      cancelled = true;
    };
  });

  // Keyboard navigation can move past the visible part of the list.
  $effect(() => {
    if (isSelected) button?.scrollIntoView({ block: "nearest" });
  });
</script>

<div class="tile">
  <button
    bind:this={button}
    class="slide"
    class:selected
    onclick={onselect}
    oncontextmenu={(event) => {
      event.preventDefault();
      // A video can't be a slide background.
      if (!image.video) onmenu(event);
    }}
  >
    <span class="thumb">
      {#if image.video}
        {#if visible}
          <!-- Metadata only: the frame at 0.5 s is the thumbnail. -->
          <video
            src="{convertFileSrc(image.video, 'lsvideo')}#t=0.5"
            preload="metadata"
            muted
            tabindex="-1"
          ></video>
        {/if}
        {#if !onair}
          <span class="play" aria-hidden="true">▶</span>
        {/if}
      {:else if thumbnail}
        <img src={thumbnail} alt="" />
      {/if}
    </span>
    <span class="name" title={image.name}>{image.name}</span>
  </button>
  {#if onair}
    <!-- Laid over the thumbnail, beside the slide button: buttons can't nest. -->
    <div class="transport">
      <TileTransport />
    </div>
  {/if}
  {#if !image.video}
    <button
      class="star"
      class:on={isTheme}
      aria-pressed={isTheme}
      title={isTheme ? $t("themeRemove") : $t("themeSet")}
      onclick={ontheme}
    >
      ★
    </button>
  {/if}
  <button
    class="remove"
    data-nodrag
    aria-label={$t("removeFromList")}
    title={$t("removeFromList")}
    onclick={onremove}
  >
    ✕
  </button>
</div>

<style>
  .tile {
    position: relative;
  }

  .star {
    position: absolute;
    top: 0.4rem;
    right: 0.4rem;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.65);
    color: #fff;
    font-size: 1.1rem;
    line-height: 1;
    cursor: pointer;
    opacity: 0;
  }

  .tile:hover .star,
  .star:focus-visible,
  .star.on {
    opacity: 1;
  }

  .star:hover,
  .star.on {
    color: var(--theme);
  }

  .remove {
    position: absolute;
    top: 0.4rem;
    left: 0.4rem;
    width: 2rem;
    height: 2rem;
    padding: 0;
    border: none;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.65);
    color: #fff;
    font-size: 0.9rem;
    line-height: 1;
    cursor: pointer;
    opacity: 0;
  }

  .tile:hover .remove,
  .remove:focus-visible {
    opacity: 1;
  }

  .remove:hover {
    color: #ff6b6b;
  }

  .transport {
    position: absolute;
    top: 0;
    left: 0;
    display: flex;
    align-items: flex-end;
    width: 100%;
    aspect-ratio: 16 / 9;
    pointer-events: none;
  }

  .transport :global(.bar) {
    border-radius: 0 0 6px 6px;
    pointer-events: auto;
  }

  .slide {
    display: block;
    width: 100%;
    padding: 0;
    border: none;
    background: none;
    color: var(--muted);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .thumb {
    position: relative;
    display: block;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    border-radius: 6px;
    background: var(--surface);
    outline: 1px solid var(--line);
  }

  .play {
    position: absolute;
    right: 0.4rem;
    bottom: 0.4rem;
    padding: 0.15rem 0.45rem;
    border-radius: 6px;
    background: rgba(0, 0, 0, 0.65);
    color: #fff;
    font-size: 0.75rem;
  }

  .thumb img,
  .thumb video {
    pointer-events: none;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  .name {
    display: block;
    padding: 0.4rem 0.1rem 0;
    overflow: hidden;
    font-size: 0.8rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .slide:hover .thumb {
    outline-color: var(--muted);
  }

  .slide:focus-visible {
    outline: none;
  }

  .slide:focus-visible .thumb {
    outline: 2px solid var(--text);
  }

  .slide.selected {
    color: var(--text);
  }

  .slide.selected .thumb {
    outline: 2px solid var(--accent-strong);
  }
</style>
