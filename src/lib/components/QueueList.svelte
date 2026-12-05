<script lang="ts">
  import { snippet, type QueueItem } from "$lib/queue";
  import { t } from "$lib/i18n";

  // The list of slides lined up for the service, shared by the Bible and Prayer
  // tabs. It only draws: each tab owns its queue and decides what a click does.
  interface Props {
    items: QueueItem[];
    selectedId: string | null;
    isLive: (item: QueueItem) => boolean;
    onselect: (id: string) => void;
    onproject: (item: QueueItem) => void;
    onmove: (id: string, delta: -1 | 1) => void;
    /** A card dragged and dropped: its position in the new order (0 = first). */
    onmoveto: (id: string, index: number) => void;
    onremove: (id: string) => void;
    onclear: () => void;
    /** Said when the list is empty; the verses' one by default. */
    empty?: string;
  }

  const {
    items,
    selectedId,
    isLive,
    onselect,
    onproject,
    onmove,
    onmoveto,
    onremove,
    onclear,
    empty,
  }: Props = $props();

  // Drag and drop to reorder, from pointer events: Tauri takes over the browser's
  // own drag and drop for files dropped on the window (MediaDrop). A drag starts
  // past a few pixels, so a click and a double click still work as before. The
  // card follows the pointer and the others slide aside to open its place.
  const DRAG_THRESHOLD = 6;
  const SCROLL_EDGE = 28;

  let list = $state<HTMLOListElement>();
  let drag = $state<{
    id: string;
    from: number;
    pointerId: number;
    startY: number;
    /** How far the card has been carried, in pixels. */
    offset: number;
    active: boolean;
    /** Where the card would land, counted without it. */
    target: number;
  } | null>(null);
  // Measured when the drag starts, so the cards sliding aside don't move the
  // targets: the middle of each card, the list's scroll, and the room one card
  // takes (its height plus the gap) for the others to slide by.
  let middles: number[] = [];
  let bounds = { min: 0, max: 0 };
  let startScroll = 0;
  let step = $state(0);
  // The click that ends a drag must not also select the card under it.
  let swallowClick = false;

  function startDrag(event: PointerEvent, id: string) {
    if (event.button !== 0) return;
    if ((event.target as Element).closest(".tools")) return;
    drag = {
      id,
      from: items.findIndex((item) => item.id === id),
      pointerId: event.pointerId,
      startY: event.clientY,
      offset: 0,
      active: false,
      target: -1,
    };
  }

  function lift() {
    if (!drag || !list) return;
    const boxes = Array.from(list.children).map((card) =>
      card.getBoundingClientRect(),
    );
    const own = boxes[drag.from];
    if (!own) return;
    middles = boxes.map((box) => box.top + box.height / 2);
    const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
    step = own.height + gap;
    // The card can travel from the first place to the last, not beyond.
    bounds = {
      min: boxes[0].top - own.top,
      max: boxes[boxes.length - 1].bottom - own.bottom,
    };
    startScroll = list.scrollTop;
    drag.active = true;
    drag.target = drag.from;
  }

  function onPointerMove(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.active) {
      if (Math.abs(event.clientY - drag.startY) < DRAG_THRESHOLD) return;
      lift();
      if (!drag.active) return;
    }
    // Near the top or bottom edge, the list scrolls to reach the other cards.
    if (list) {
      const box = list.getBoundingClientRect();
      if (event.clientY < box.top + SCROLL_EDGE) list.scrollTop -= 10;
      else if (event.clientY > box.bottom - SCROLL_EDGE) list.scrollTop += 10;
    }
    const scrolled = (list?.scrollTop ?? 0) - startScroll;
    const offset = Math.min(
      Math.max(event.clientY - drag.startY + scrolled, bounds.min),
      bounds.max,
    );
    drag.offset = offset;
    // The card's middle, where it is now, against the others' (as they were).
    const from = drag.from;
    const middle = middles[from] + offset;
    let target = 0;
    middles.forEach((other, index) => {
      if (index !== from && middle > other) target++;
    });
    drag.target = target;
  }

  function onPointerUp(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (drag.active) {
      const { id, from, target } = drag;
      if (target !== from) onmoveto(id, target);
      swallowClick = true;
      setTimeout(() => (swallowClick = false));
    }
    drag = null;
  }

  /** How far a card is moved while another is dragged: aside, or with the pointer. */
  function shift(index: number): string | undefined {
    if (!drag?.active) return undefined;
    const { from, target, offset } = drag;
    if (index === from) return `translateY(${offset}px)`;
    if (from < target && index > from && index <= target) {
      return `translateY(${-step}px)`;
    }
    if (target < from && index >= target && index < from) {
      return `translateY(${step}px)`;
    }
    return undefined;
  }
</script>

<svelte:window
  onpointermove={onPointerMove}
  onpointerup={onPointerUp}
  onpointercancel={() => (drag = null)}
  onkeydown={(event) => {
    if (event.key === "Escape" && drag?.active) drag = null;
  }}
/>

<div class="box">
  <div class="head">
    {#if items.length > 0}
      <button class="clear" onclick={onclear}>{$t("queueClear")}</button>
    {/if}
  </div>

  {#if items.length === 0}
    <p class="empty">{empty ?? $t("queueEmpty")}</p>
  {:else}
    <!-- The list scrolls inside the room it is given, with a thin bar that only
         shows its thumb. -->
    <ol class="list" class:dragging={drag?.active} bind:this={list}>
      {#each items as item, index (item.id)}
        {@const live = isLive(item)}
        <!-- A card per slide: the reference in the slides' yellow, then the
             start of the text. The buttons show on hover or when chosen. -->
        <li
          class:live
          class:selected={item.id === selectedId}
          class:lifted={drag?.active && drag.from === index}
          style:transform={shift(index)}
          onpointerdown={(event) => startDrag(event, item.id)}
        >
          <button
            class="main"
            onclick={() => {
              if (!swallowClick) onselect(item.id);
            }}
            ondblclick={() => onproject(item)}
          >
            <span class="top">
              <span class="title">{item.passage.text}</span>
              {#if live}<span class="tag">{$t("live")}</span>{/if}
            </span>
            <span class="snippet">{snippet(item.passage)}</span>
          </button>
          <span class="tools">
            <button
              class="icon"
              disabled={index === 0}
              aria-label={$t("queueUp")}
              title={$t("queueUp")}
              onclick={() => onmove(item.id, -1)}>↑</button
            >
            <button
              class="icon"
              disabled={index === items.length - 1}
              aria-label={$t("queueDown")}
              title={$t("queueDown")}
              onclick={() => onmove(item.id, 1)}>↓</button
            >
            <button
              class="icon"
              aria-label={$t("queueRemove")}
              title={$t("queueRemove")}
              onclick={() => onremove(item.id)}>✕</button
            >
          </span>
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  /* The same rectangle as the list of books. */
  .box {
    display: flex;
    flex: 1 1 0;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
    min-height: var(--queue-min, 6rem);
    margin-top: var(--queue-gap, 0.75rem);
    padding: 0.25rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: #1c1c1c;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: flex-end;
  }

  .empty {
    margin: 0;
    padding: 0.25rem 0.5rem;
    color: var(--muted);
    font-size: 0.8rem;
  }

  button {
    height: 2rem;
    padding: 0 0.75rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 0.875rem;
    cursor: pointer;
  }

  button:hover {
    border-color: var(--muted);
  }

  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .clear {
    height: 1.6rem;
    white-space: nowrap;
    font-size: 0.8rem;
  }

  .list {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 0.4rem;
    min-height: 0;
    margin: 0;
    padding: 0.15rem;
    overflow-x: hidden;
    overflow-y: auto;
    list-style: none;
    scrollbar-width: thin;
    scrollbar-color: #3d3d3d transparent;
  }

  li {
    position: relative;
    display: flex;
    flex: none;
    min-width: 0;
    overflow: hidden;
    border: 1px solid #2c2c2c;
    border-radius: 8px;
    background: #242424;
    transition:
      border-color 0.12s,
      background 0.12s;
  }

  li:hover {
    border-color: #3a3a3a;
    background: #2a2a2a;
  }

  /* Previewed, like the chosen book. */
  li.selected {
    border-color: var(--accent-line);
    background: var(--accent-row);
  }

  /* On the projector: outlined in the on-air light's green, the colour that
     means "the audience sees this" across the app. */
  li.live {
    border-color: rgba(47, 191, 113, 0.55);
  }

  li {
    box-shadow: var(--lift, 0 0 transparent);
  }

  /* Dragging: the card is picked up and follows the pointer, the others slide
     aside to open its place. The slide is animated only during the drag: on the
     drop the cards take their new order at once, without bouncing. */
  .list.dragging {
    cursor: grabbing;
    user-select: none;
  }

  .list.dragging .main {
    cursor: grabbing;
  }

  .list.dragging li {
    transition: transform 0.18s ease;
  }

  .list.dragging li.lifted {
    z-index: 1;
    border-color: var(--accent-line);
    background: #303030;
    transition: none;
    --lift: 0 10px 24px rgba(0, 0, 0, 0.55);
  }

  .main {
    display: flex;
    flex: 1;
    flex-direction: column;
    align-items: stretch;
    gap: 0.3rem;
    min-width: 0;
    height: auto;
    padding: 0.6rem 0.75rem 0.65rem 0.9rem;
    border: none;
    border-radius: 0;
    background: transparent;
    text-align: left;
  }

  .main:hover {
    border-color: transparent;
  }

  .top {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    /* Room for the buttons, which float over the top right corner. */
    padding-right: 5.5rem;
  }

  .title {
    overflow: hidden;
    color: #f5c400;
    font-size: 0.8rem;
    font-weight: 800;
    letter-spacing: 0.03em;
    text-overflow: ellipsis;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .tag {
    display: flex;
    flex: none;
    align-items: center;
    gap: 0.3rem;
    color: #2fbf71;
    font-size: 0.68rem;
    font-weight: 700;
  }

  .tag::before {
    content: "";
    width: 0.45rem;
    height: 0.45rem;
    border-radius: 50%;
    background: currentColor;
  }

  /* Two lines of the text, light enough to read at a glance. */
  .snippet {
    display: -webkit-box;
    overflow: hidden;
    color: #c8c8c8;
    font-size: 0.82rem;
    line-height: 1.35;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
  }

  .tools {
    position: absolute;
    top: 0.3rem;
    right: 0.3rem;
    display: flex;
    gap: 2px;
    opacity: 0;
    transition: opacity 0.12s;
  }

  li:hover .tools,
  li.selected .tools,
  li:focus-within .tools {
    opacity: 1;
  }

  .icon {
    width: 1.6rem;
    height: 1.6rem;
    padding: 0;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--muted);
    font-size: 0.8rem;
  }

  .icon:hover:not(:disabled) {
    background: #3a3a3a;
    color: var(--text);
  }
</style>
