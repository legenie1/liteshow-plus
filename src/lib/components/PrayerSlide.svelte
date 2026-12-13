<script lang="ts">
  import { resolveBackground } from "$lib/backgrounds";
  import { backgroundUrls } from "$lib/stores/backgrounds";
  import { tokenize } from "$lib/highlight";
  import { scripturePairs, splitFooter } from "$lib/prayer";
  import { BIBLE_FONT_RANGE } from "$lib/settings";
  import { slideSettings } from "$lib/stores/settings";
  import type { PrayerPoint } from "$lib/types";

  interface Props {
    prayer: PrayerPoint;
    /** Given only by the Bible preview: its words become clickable to highlight them. */
    onpick?: (block: number, word: number, shift: boolean) => void;
    /**
     * Text only, on a transparent slide: the projector and the live screen draw
     * the background underneath, so a new slide or the blackout only changes the
     * text, never the picture.
     */
    bare?: boolean;
  }

  const { prayer, onpick, bare = false }: Props = $props();

  // The settings decide the background, the footer and (for the Bible) the text size.
  const kind = $derived(prayer.kind || "prayer");
  const backgroundId = $derived($slideSettings.backgrounds[kind]);
  const background = $derived(
    resolveBackground(backgroundId, $backgroundUrls, kind),
  );
  const showFooter = $derived($slideSettings.footers[kind]);
  const footerText = $derived($slideSettings.footerText.trim());
  // The verse size set in points, as a factor of the 30 pt the CSS is drawn at.
  // It sizes the verse only: the reference stays at its own size, never above it.
  const verseScale = $derived(
    kind === "bible"
      ? $slideSettings.bibleFontSize / BIBLE_FONT_RANGE.default
      : 1,
  );

  /** The smallest a long text may shrink to. */
  const MIN_SCALE = 0.4;

  let slide = $state<HTMLDivElement>();
  let content = $state<HTMLDivElement>();

  // Every size below is in container units, so the slide looks the same in the
  // preview and on the projector. `--fit` shrinks all the text sizes together
  // when a long text overflows, rather than letting it be cut off.

  function fit() {
    if (!content) return;
    const node = content;
    const overflows = (scale: number) => {
      node.style.setProperty("--fit", String(scale));
      return node.scrollHeight > node.clientHeight + 1;
    };
    if (!overflows(1)) return;
    // Binary search for the largest scale that fits (a few layouts, not dozens).
    let low = MIN_SCALE;
    let high = 1;
    for (let i = 0; i < 10; i++) {
      const middle = (low + high) / 2;
      if (overflows(middle)) high = middle;
      else low = middle;
    }
    node.style.setProperty("--fit", String(low));
  }

  // Only lyrics and scriptures can be moved up or down.
  const align = $derived(
    kind === "lyrics"
      ? $slideSettings.lyricsAlign
      : kind === "bible"
        ? $slideSettings.bibleAlign
        : undefined,
  );

  // The Bible's "split" template: one labelled block per translation.
  const passages = $derived(prayer.passages ?? []);

  $effect(() => {
    // Read the fields so the effect re-runs when any of them changes.
    void [
      prayer.text,
      prayer.reference,
      prayer.verse,
      passages,
      content,
      verseScale,
      // The position changes the room the text has, so the fit starts again.
      align,
      $slideSettings.textPadding,
    ];
    fit();
  });

  $effect(() => {
    if (!slide) return;
    const observer = new ResizeObserver(fit);
    observer.observe(slide);
    return () => observer.disconnect();
  });
</script>

<!-- Bible verses can carry highlighted stretches (see highlight.ts), drawn yellow. -->
{#snippet rich(text: string, block: number)}
  {#each tokenize(text) as piece, i (i)}
    {#if piece.word !== null && onpick}
      {@const word = piece.word}
      <button
        type="button"
        class="word"
        class:hl={piece.marked}
        tabindex="-1"
        onclick={(event) => onpick(block, word, event.shiftKey)}
        >{piece.text}</button
      >
    {:else}
      <span class:hl={piece.marked}>{piece.text}</span>
    {/if}
  {/each}
{/snippet}

<div
  bind:this={slide}
  class="slide"
  class:chalkboard={backgroundId === "chalkboard"}
  class:bare
  style:--background={background.url ? `url(${background.url})` : "none"}
  style:--veil={background.veil}
  style:--verse-scale={verseScale}
  style:--pad-top={`${$slideSettings.textPadding.top}cqh`}
  style:--pad-bottom={`${$slideSettings.textPadding.bottom}cqh`}
  style:--pad-left={`${$slideSettings.textPadding.left}cqw`}
  style:--pad-right={`${$slideSettings.textPadding.right}cqw`}
>
  {#if prayer.number.trim()}
    <span class="badge">{prayer.number.trim()}</span>
  {/if}

  {#if passages.length > 0}
    <div
      bind:this={content}
      class="content split"
      class:bible={kind === "bible"}
      data-align={align}
    >
      <!-- Auto margins centre the blocks, yet let a long text overflow downwards
           so the fit loop can measure it (centring with flex would hide the top). -->
      <div class="blocks">
        {#each passages as passage, index (index)}
          {#if index > 0}<hr />{/if}
          <span class="pill">{passage.label}</span>
          <p class="split-verse">
            {#if kind === "bible"}{@render rich(
                passage.verse,
                index,
              )}{:else}{passage.verse.trim()}{/if}
          </p>
        {/each}
      </div>
    </div>
  {:else}
    <div
      bind:this={content}
      class="content"
      class:lyrics={kind === "lyrics"}
      class:bible={kind === "bible"}
      class:prayer={kind === "prayer"}
      data-align={align}
    >
      <p class="title">{prayer.text.trim()}</p>
      <!-- A song's name is not repeated under its lyrics. -->
      {#if kind !== "lyrics" && (prayer.reference.trim() || prayer.verse.trim())}
        <div class="scripture">
          {#if kind === "prayer"}
            <!-- One reference above its verse per translation, stacked. -->
            {#each scripturePairs(prayer.reference, prayer.verse) as pair, index (index)}
              <div class="pair">
                {#if pair.reference}<p class="reference">
                    {pair.reference}
                  </p>{/if}
                {#if pair.verse}<p class="verse">{pair.verse}</p>{/if}
              </div>
            {/each}
          {:else}
            {#if prayer.reference.trim()}
              <p class="reference">{prayer.reference.trim()}</p>
            {/if}
            {#if prayer.verse.trim()}
              <p class="verse">
                {#if kind === "bible"}{@render rich(
                    prayer.verse,
                    0,
                  )}{:else}{prayer.verse.trim()}{/if}
              </p>
            {/if}
          {/if}
        </div>
      {/if}
    </div>
  {/if}

  {#if showFooter && footerText}
    <p class="footer">
      {#each splitFooter(footerText) as piece, index (index)}{#if piece.accent}<em
            >{piece.text}</em
          >{:else}{piece.text}{/if}{/each}
    </p>
  {/if}
</div>

<style>
  .slide {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    container-type: size;
    overflow: hidden;
    /* The veil keeps white text readable on a bright picture. */
    background:
      linear-gradient(var(--veil), var(--veil)),
      #06140c var(--background) center / cover no-repeat;
    color: #fff;
    font-family: Bahnschrift, "Arial Narrow", "Segoe UI", sans-serif;
    font-stretch: 75%;
    text-shadow: 0 0.15cqw 0.5cqw rgba(0, 0, 0, 0.45);
  }

  .slide.bare {
    background: none;
  }

  /* The chalkboard has its logo in the top-right corner: keep the text clear. */
  .chalkboard .content {
    right: calc(15cqw + var(--pad-right));
  }

  /* Split template: centred, with tight margins so the text reads from the back
     of a large hall (the centred pill stays clear of a corner logo). */
  .content.split {
    top: calc(5cqw + var(--pad-top));
    bottom: calc(6cqw + var(--pad-bottom));
    left: calc(5cqw + var(--pad-left));
    right: calc(5cqw + var(--pad-right));
    display: flex;
    flex-direction: column;
  }

  .blocks {
    margin: auto 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    font-family: "Segoe UI", Inter, Helvetica, Arial, sans-serif;
    font-stretch: normal;
  }

  .pill {
    padding: calc(0.5cqw * var(--verse-scale, 1) * var(--fit, 1))
      calc(2cqw * var(--verse-scale, 1) * var(--fit, 1));
    border-radius: 0.6cqw;
    background: #f5c400;
    color: #1a1a1a;
    /* A fixed share of the verse (about three quarters): it grows and shrinks
       with it, so it stays readable and never outgrows the text. */
    font-size: calc(2.3cqw * var(--verse-scale, 1) * var(--fit, 1));
    font-weight: 800;
    text-transform: uppercase;
    text-shadow: none;
  }

  .split-verse {
    margin-top: calc(0.8cqw * var(--fit, 1));
    /* 30 pt on a 960 pt wide slide, times the size setting: the points are exact. */
    font-size: calc(3.125cqw * var(--verse-scale, 1) * var(--fit, 1));
    font-weight: 700;
    line-height: 1.18;
  }

  hr {
    width: 100%;
    margin: calc(1.1cqw * var(--fit, 1)) 0;
    border: none;
    border-top: 0.12cqw solid rgba(255, 255, 255, 0.25);
  }

  /* Highlighted words: yellowish, as when the pastor asks to underline. */
  .hl {
    color: #ffd84a;
  }

  .word {
    display: inline;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 0.3cqw;
    background: none;
    color: inherit;
    font: inherit;
    text-shadow: inherit;
    cursor: pointer;
    user-select: none;
  }

  .word:hover {
    background: rgba(255, 216, 74, 0.25);
  }

  .word.hl {
    color: #ffd84a;
  }

  .badge {
    position: absolute;
    left: calc(3.2cqw + var(--pad-left));
    top: calc(2.2cqw + var(--pad-top));
    display: grid;
    place-items: center;
    width: 5.6cqw;
    height: 7.8cqw;
    border-radius: 1cqw 0.3cqw 1.8cqw 1cqw;
    background: #f5b301;
    color: #3a2a00;
    font-size: 4.2cqw;
    font-weight: 800;
    text-shadow: none;
  }

  .content {
    position: absolute;
    top: calc(6.2cqw + var(--pad-top));
    bottom: calc(6.4cqw + var(--pad-bottom));
    left: calc(10.9cqw + var(--pad-left));
    right: calc(5cqw + var(--pad-right));
    overflow: hidden;
  }

  p {
    margin: 0;
    white-space: pre-line;
  }

  .title {
    font-size: calc(5.4cqw * var(--fit, 1));
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.01em;
  }

  /* Lyrics: centred, with room above and the icons of the background below. The
     auto margins centre the text yet let a long one grow downwards, so the fit
     loop can measure it. */
  .content.lyrics {
    top: calc(10cqw + var(--pad-top));
    bottom: calc(9cqw + var(--pad-bottom));
    left: calc(8cqw + var(--pad-left));
    right: calc(8cqw + var(--pad-right));
    display: flex;
    flex-direction: column;
    text-align: center;
  }

  .lyrics .title {
    margin: auto 0;
    line-height: 1.14;
  }

  /* Top: the background is empty up there, so the text can sit close to the edge.
     (Bottom keeps its margin: the footer line and the icons live down there.) */
  .content.lyrics[data-align="top"] {
    top: calc(4cqw + var(--pad-top));
  }

  /* Top and bottom: the auto margin on the other side pushes the text there. */
  .lyrics[data-align="top"] .title {
    margin: 0 0 auto;
  }

  .lyrics[data-align="bottom"] .title {
    margin: auto 0 0;
  }

  /* Scriptures: the same three positions, with the auto margins around the
     reference and the verse taken together. */
  .content.bible:not(.split) {
    display: flex;
    flex-direction: column;
  }

  .bible:not(.split) > :first-child {
    margin-top: auto;
  }

  .bible:not(.split) > :last-child {
    margin-bottom: auto;
  }

  .bible[data-align="top"]:not(.split) > :first-child,
  .bible[data-align="top"] .blocks {
    margin-top: 0;
  }

  .bible[data-align="bottom"]:not(.split) > :last-child,
  .bible[data-align="bottom"] .blocks {
    margin-bottom: 0;
  }

  .bible[data-align="bottom"] .blocks {
    margin-top: auto;
  }

  .bible[data-align="top"] .blocks {
    margin-bottom: auto;
  }

  /* Top leaves a strip at the bottom to the picture (a logo, a short banner): a
     long passage shrinks to stay above it. Kept narrow so the text stays large. */
  .content.bible[data-align="top"] {
    bottom: calc(10cqw + var(--pad-bottom));
  }

  /* A Bible slide queued before the one-block template: its heading and its
     translations line follow the verse, a little smaller. */
  .bible .title {
    font-size: calc(2.6cqw * var(--verse-scale, 1) * var(--fit, 1));
  }

  .bible .reference {
    font-size: calc(2.3cqw * var(--verse-scale, 1) * var(--fit, 1));
  }

  .scripture {
    margin-top: calc(5cqw * var(--fit, 1));
    font-family: "Segoe UI", Inter, Helvetica, Arial, sans-serif;
    font-stretch: normal;
  }

  .reference {
    margin-bottom: calc(0.6cqw * var(--fit, 1));
    color: #f2b632;
    font-size: calc(2.7cqw * var(--fit, 1));
    font-weight: 500;
  }

  .verse {
    font-size: calc(2.85cqw * var(--verse-scale, 1) * var(--fit, 1));
    line-height: 1.32;
  }

  /* Prayer: per translation, its reference in yellow above its verse; the
     second pair sits under the first. Regular weight, as before. */
  .prayer .scripture {
    margin-top: calc(4cqw * var(--fit, 1));
  }

  /* The reference sits close to its verse. */
  .prayer .reference {
    margin-bottom: calc(0.1cqw * var(--fit, 1));
    line-height: 1.15;
  }

  .prayer .pair + .pair {
    margin-top: calc(2cqw * var(--fit, 1));
  }

  .prayer .verse {
    line-height: 1.28;
  }

  .footer {
    position: absolute;
    left: var(--pad-left);
    right: var(--pad-right);
    bottom: calc(2.4cqw + var(--pad-bottom));
    text-align: center;
    text-transform: uppercase;
    white-space: pre;
    font-size: 1.8cqw;
    font-weight: 800;
    text-shadow: none;
  }

  .footer em {
    color: #f5b301;
    font-size: 1.25cqw;
    font-weight: 700;
  }
</style>
