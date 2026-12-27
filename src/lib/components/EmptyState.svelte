<script lang="ts">
  interface Props {
    kind: "images" | "videos";
    title: string;
    hint: string;
  }

  const { kind, title, hint }: Props = $props();
</script>

<div class="empty">
  <svg viewBox="0 0 240 170" width="240" height="170" aria-hidden="true">
    <circle class="glow" cx="120" cy="82" r="78" />
    <!-- Two cards fanned out behind the front one. -->
    <rect
      class="card back"
      x="52"
      y="42"
      width="104"
      height="70"
      rx="9"
      transform="rotate(-11 104 77)"
    />
    <rect
      class="card back"
      x="84"
      y="42"
      width="104"
      height="70"
      rx="9"
      transform="rotate(11 136 77)"
    />
    <rect class="card front" x="62" y="44" width="116" height="78" rx="10" />
    {#if kind === "images"}
      <circle class="sun" cx="150" cy="66" r="8" />
      <path class="hill far" d="M70 114l34-36 24 25 14-13 28 24z" />
      <path class="hill" d="M70 114l24-22 30 22z" />
    {:else}
      <circle class="play" cx="120" cy="83" r="20" />
      <path class="triangle" d="M114 73l17 10-17 10z" />
    {/if}
    <!-- The drop: an arrow coming down onto a tray. -->
    <path class="stroke" d="M120 128v18m-8-8l8 8 8-8" />
    <path class="stroke tray" d="M82 144v10h76v-10" />
    <path class="spark" d="M44 46v12m-6-6h12M198 108v10m-5-5h10" />
  </svg>
  <p class="title">{title}</p>
  <p class="hint">{hint}</p>
</div>

<style>
  .empty {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.35rem;
    min-width: 0;
    min-height: 0;
    padding: 1rem;
    overflow: hidden;
    text-align: center;
  }

  svg {
    max-width: 100%;
    margin-bottom: 0.75rem;
  }

  .glow {
    fill: color-mix(in srgb, var(--accent) 7%, transparent);
  }

  .card {
    stroke-width: 1.5;
  }

  .back {
    fill: var(--surface);
    stroke: var(--line);
  }

  .front {
    fill: #222b38;
    stroke: var(--accent-strong);
  }

  .sun {
    fill: var(--theme);
  }

  .hill {
    fill: var(--accent-muted);
  }

  .hill.far {
    opacity: 0.5;
  }

  .play {
    fill: var(--accent-muted);
  }

  .triangle {
    fill: #fff;
  }

  .stroke,
  .spark {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .tray {
    stroke: var(--muted);
  }

  .spark {
    opacity: 0.5;
    stroke-width: 2;
  }

  p {
    margin: 0;
  }

  .title {
    font-size: 1rem;
  }

  .hint {
    color: var(--muted);
    font-size: 0.85rem;
  }
</style>
