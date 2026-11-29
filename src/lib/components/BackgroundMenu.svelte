<script lang="ts">
  import { KINDS } from "$lib/settings";
  import type { SlideKind } from "$lib/types";
  import { t } from "$lib/i18n";

  interface Props {
    /** Where the right click happened, in window coordinates. */
    x: number;
    y: number;
    onpick: (kinds: SlideKind[]) => void;
    onclose: () => void;
  }

  const { x, y, onpick, onclose }: Props = $props();

  const kindLabel = {
    prayer: "tabPrayer",
    bible: "tabBible",
    dictionary: "tabDictionary",
    lyrics: "tabLyrics",
  } as const;

  let menu = $state<HTMLDivElement>();
  let width = $state(0);
  let height = $state(0);

  // Opened near an edge, the menu stays inside the window.
  const left = $derived(
    Math.max(4, Math.min(x, window.innerWidth - width - 4)),
  );
  const top = $derived(
    Math.max(4, Math.min(y, window.innerHeight - height - 4)),
  );

  $effect(() => {
    menu?.querySelector("button")?.focus({ preventScroll: true });
  });

  function onWindowPointerDown(event: PointerEvent) {
    if (!menu?.contains(event.target as Node)) onclose();
  }

  // Captured before the app's shortcuts: while the menu is open, the arrows move
  // inside it instead of changing the projected slide.
  function onWindowKeydown(event: KeyboardEvent) {
    if (event.key === "Enter" || event.key === " ") {
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.key === "Escape" || event.key === "Tab") {
      onclose();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const buttons = [...(menu?.querySelectorAll("button") ?? [])];
      const step = event.key === "ArrowDown" ? 1 : -1;
      const from = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[(from + step + buttons.length) % buttons.length]?.focus();
    }
  }
</script>

<svelte:window
  onpointerdown={onWindowPointerDown}
  onkeydowncapture={onWindowKeydown}
  onwheel={onclose}
  onresize={onclose}
  onblur={onclose}
/>

<div
  bind:this={menu}
  bind:offsetWidth={width}
  bind:offsetHeight={height}
  class="menu"
  role="menu"
  tabindex="-1"
  style:left="{left}px"
  style:top="{top}px"
  oncontextmenu={(event) => event.preventDefault()}
>
  <span class="title">{$t("bgSetAs")}</span>
  <button role="menuitem" onclick={() => onpick(KINDS)}
    >{$t("bgAllSlides")}</button
  >
  <hr />
  {#each KINDS as kind (kind)}
    <button role="menuitem" onclick={() => onpick([kind])}
      >{$t(kindLabel[kind])}</button
    >
  {/each}
</div>

<style>
  .menu {
    position: fixed;
    z-index: 20;
    display: flex;
    flex-direction: column;
    min-width: 13rem;
    padding: 0.35rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #1c1c1c;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  }

  .title {
    padding: 0.3rem 0.5rem;
    color: var(--muted);
    font-size: 0.75rem;
  }

  button {
    padding: 0.4rem 0.5rem;
    border: none;
    border-radius: 4px;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 0.875rem;
    text-align: left;
    cursor: pointer;
  }

  button:hover,
  button:focus-visible {
    outline: none;
    background: var(--accent-fill);
    color: var(--accent);
  }

  hr {
    width: 100%;
    margin: 0.25rem 0;
    border: none;
    border-top: 1px solid var(--line);
  }
</style>
