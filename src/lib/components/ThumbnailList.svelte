<script lang="ts">
  import { tick } from "svelte";
  import { flip } from "svelte/animate";
  import { images } from "$lib/stores/images";
  import { currentVideo, videoProgress } from "$lib/stores/projection";
  import { liveSlidePath, showSlide } from "$lib/stores/slides";
  import { listen } from "@tauri-apps/api/event";
  import type { VideoProgress } from "$lib/video";
  import { themeImage, toggleTheme } from "$lib/stores/theme";
  import { useAsBackground } from "$lib/stores/backgrounds";
  import { moveImage, removeImage } from "$lib/stores/media";
  import { sortable } from "$lib/sortable";
  import EmptyState from "$lib/components/EmptyState.svelte";
  import ThumbnailRow from "$lib/components/ThumbnailRow.svelte";
  import BackgroundMenu from "$lib/components/BackgroundMenu.svelte";
  import { t } from "$lib/i18n";
  import type { SlideKind } from "$lib/types";

  // The projection window reports where its video is, for the live tile's bar.
  $effect(() => {
    const unlisten = listen<VideoProgress>("video-progress", (event) => {
      videoProgress.set(event.payload);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  });
  let menu = $state<{ path: string; x: number; y: number } | null>(null);
  // The result of the last "set as background": nothing else on this tab shows it.
  let notice = $state<{ text: string; failed: boolean } | null>(null);

  async function setAsBackground(path: string, kinds: SlideKind[]) {
    menu = null;
    try {
      await useAsBackground(path, kinds);
      notice = { text: $t("bgSetDone"), failed: false };
    } catch (err) {
      notice = {
        text: (err as { message?: string }).message ?? String(err),
        failed: true,
      };
    }
  }

  $effect(() => {
    if (!notice) return;
    const timer = setTimeout(
      () => (notice = null),
      notice.failed ? 6000 : 2500,
    );
    return () => clearTimeout(timer);
  });

  // The other tiles glide into the gap left by a removed one. Only then: after a
  // drag they are already in place.
  let removing = false;

  function remove(key: string) {
    removing = true;
    removeImage(key);
    void tick().then(() => (removing = false));
  }
</script>

{#if $images.length === 0}
  <EmptyState kind="images" title={$t("noImages")} hint={$t("noImagesHint")} />
{:else}
  <ul class="grid" use:sortable={moveImage}>
    {#each $images as image (image.path)}
      <li animate:flip={{ duration: () => (removing ? 180 : 0) }}>
        <ThumbnailRow
          {image}
          selected={$liveSlidePath === image.path}
          isTheme={$themeImage === image.path}
          onselect={() => showSlide(image.path)}
          onair={Boolean(image.video) && image.video === $currentVideo}
          ontheme={() => toggleTheme(image.path)}
          onremove={() => remove(image.path)}
          onmenu={(event) =>
            (menu = { path: image.path, x: event.clientX, y: event.clientY })}
        />
      </li>
    {/each}
  </ul>
{/if}

{#if menu}
  {@const path = menu.path}
  <!-- Re-created for each right click, so it takes the focus again. -->
  {#key menu}
    <BackgroundMenu
      x={menu.x}
      y={menu.y}
      onpick={(kinds) => setAsBackground(path, kinds)}
      onclose={() => (menu = null)}
    />
  {/key}
{/if}

{#if notice}
  <p class="notice" class:failed={notice.failed} role="status">{notice.text}</p>
{/if}

<style>
  .grid {
    flex: 1;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    align-content: start;
    gap: 1.25rem 1rem;
    margin: 0;
    padding: 1rem;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-gutter: stable;
    list-style: none;
  }

  .grid li {
    min-width: 0;
  }

  .notice {
    position: fixed;
    bottom: 1rem;
    left: 50%;
    z-index: 15;
    translate: -50% 0;
    margin: 0;
    padding: 0.5rem 0.9rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #1c1c1c;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
    font-size: 0.85rem;
  }

  .notice.failed {
    color: #ff6b6b;
  }
</style>
