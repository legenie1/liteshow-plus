<script lang="ts">
  import { tick } from "svelte";
  import { flip } from "svelte/animate";
  import { previewVideo, videos } from "$lib/stores/videos";
  import {
    currentVideo,
    selectVideo,
    toggleVideoLoop,
    toggleVideoMute,
    videoLoop,
    videoMuted,
  } from "$lib/stores/projection";
  import { moveVideo, removeVideo } from "$lib/stores/media";
  import { sortable } from "$lib/sortable";
  import EmptyState from "$lib/components/EmptyState.svelte";
  import VideoRow from "$lib/components/VideoRow.svelte";
  import VideoPreview from "$lib/components/VideoPreview.svelte";
  import VideoPlayer from "$lib/components/VideoPlayer.svelte";
  import { t } from "$lib/i18n";

  // The other tiles glide into the gap left by a removed one. Only then: after a
  // drag they are already in place.
  let removing = false;

  function remove(key: string) {
    removing = true;
    removeVideo(key);
    void tick().then(() => (removing = false));
  }
</script>

<div class="videos">
  {#if $videos.length === 0}
    <EmptyState
      kind="videos"
      title={$t("noVideos")}
      hint={$t("noVideosHint")}
    />
  {:else}
    <ul class="grid" use:sortable={moveVideo}>
      {#each $videos as video (video.name)}
        <li animate:flip={{ duration: () => (removing ? 180 : 0) }}>
          <VideoRow
            {video}
            selected={$currentVideo === video.name}
            previewed={$previewVideo === video.name}
            looping={$videoLoop}
            muted={$videoMuted}
            onselect={() => previewVideo.set(video.name)}
            onproject={() => {
              previewVideo.set(video.name);
              void selectVideo(video.name);
            }}
            ontoggleloop={toggleVideoLoop}
            ontogglemute={toggleVideoMute}
            onremove={() => remove(video.name)}
          />
        </li>
      {/each}
    </ul>
  {/if}

  <!-- Two screens, as in the Bible and Prayer tabs: the preview (private), then
       what the projector shows. -->
  <aside class="side">
    <VideoPreview />
    <VideoPlayer />
  </aside>
</div>

<style>
  .videos {
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(18rem, 24rem);
  }

  /* A narrow window puts the two screens under the list. */
  @media (max-width: 800px) {
    .videos {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(10rem, 1fr) minmax(0, auto);
    }

    .side {
      max-height: 55vh;
      border-top: 1px solid var(--line);
      border-left: none;
    }
  }

  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    align-content: start;
    gap: 1.25rem 1rem;
    min-height: 0;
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

  .side {
    display: flex;
    flex-direction: column;
    gap: 1rem;
    min-height: 0;
    padding: 0.75rem 1rem 1rem;
    overflow-y: auto;
    scrollbar-gutter: stable;
    border-left: 1px solid var(--line);
  }
</style>
