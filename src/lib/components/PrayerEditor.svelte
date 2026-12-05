<script lang="ts">
  import { onMount, untrack } from "svelte";
  import { get } from "svelte/store";
  import { currentPrayer, selectPrayer } from "$lib/stores/projection";
  import {
    activeTranslations,
    loadBible,
    selectedTranslations,
  } from "$lib/stores/bible";
  import {
    completeOnKey,
    parseLooseReference,
    scriptureFor,
    type BibleTexts,
  } from "$lib/bible";
  import { prayerDraft, prayerHistory } from "$lib/stores/prayer";
  import {
    addToHistory,
    canProject,
    EMPTY_PRAYER,
    nextPrayer,
    stepNumber,
  } from "$lib/prayer";
  import { language, t } from "$lib/i18n";
  import type { PrayerPoint } from "$lib/types";
  import type { QueueItem } from "$lib/queue";
  import { prayerQueue } from "$lib/stores/queue";
  import LiveScreen from "$lib/components/LiveScreen.svelte";
  import PrayerSlide from "$lib/components/PrayerSlide.svelte";
  import VersionPicker from "$lib/components/VersionPicker.svelte";
  import QueueList from "$lib/components/QueueList.svelte";

  let textArea = $state<HTMLTextAreaElement>();

  // --- Verse from the Bible -------------------------------------------------
  // Typing a reference fills in the verse text and tidies the reference line.
  // Both only follow while the operator hasn't taken over: a verse or a reference
  // they changed by hand is left alone (the button below can still refill it).
  let texts = $state<BibleTexts>({});
  let autoVerse = "";
  let autoReference = "";

  // The Bible files are big: fetched the first time they are needed, then again
  // whenever another translation is chosen.
  let bibleWanted = $state(false);
  const ensureBible = () => (bibleWanted = true);
  const ready = $derived(
    $activeTranslations.length > 0 &&
      $activeTranslations.every((translation) => texts[translation.id]),
  );
  $effect(() => {
    if (!bibleWanted) return;
    const ids = $selectedTranslations.filter((id) => !texts[id]);
    if (ids.length === 0) return;
    loadBible(ids).then(
      (loaded) => (texts = { ...texts, ...loaded }),
      () => {
        // Without the files the fields simply stay manual.
      },
    );
  });

  onMount(() => {
    if ($prayerDraft.reference.trim() !== "") ensureBible();
  });

  const reference = $derived($prayerDraft.reference);
  const parsed = $derived(parseLooseReference(reference));
  const scripture = $derived(
    parsed && ready ? scriptureFor(parsed, $activeTranslations, texts) : null,
  );
  const missing = $derived(parsed !== null && ready && !scripture);
  const canFill = $derived(
    scripture !== null && $prayerDraft.verse !== scripture.verse,
  );

  $effect(() => {
    const found = scripture;
    if (!found) return;
    untrack(() => {
      const draft = get(prayerDraft);
      const verse =
        draft.verse.trim() === "" || draft.verse === autoVerse
          ? found.verse
          : draft.verse;
      // A reference the operator is still typing is not rewritten; one we wrote
      // ourselves follows the language choice.
      const reference =
        draft.reference === autoReference ? found.reference : draft.reference;
      autoVerse = found.verse;
      autoReference =
        reference === found.reference ? found.reference : autoReference;
      if (verse !== draft.verse || reference !== draft.reference) {
        prayerDraft.update((p) => ({ ...p, verse, reference }));
      }
    });
  });

  function fillVerse() {
    if (!scripture) return;
    const { verse } = scripture;
    autoVerse = verse;
    prayerDraft.update((p) => ({ ...p, verse }));
  }

  // Once the field is left, "jn 3 16" becomes "John 3:16 (KJV)".
  function tidyReference() {
    if (!scripture || $prayerDraft.reference === scripture.reference) return;
    const tidy = scripture.reference;
    autoReference = tidy;
    prayerDraft.update((p) => ({ ...p, reference: tidy }));
  }

  // Space or Tab moves on to the next part, as in the Bible tab: "john" Space,
  // "3" Space. Tab with nothing left to complete moves to the next field as usual.
  function onReferenceKeydown(
    event: KeyboardEvent & { currentTarget: HTMLInputElement },
  ) {
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.shiftKey && event.key === "Tab") {
      return;
    }
    const typed = $prayerDraft.reference;
    if (event.currentTarget.selectionStart !== typed.length) return;
    const completed = completeOnKey(typed, event.key, $language);
    if (completed !== null) {
      event.preventDefault();
      prayerDraft.update((p) => ({ ...p, reference: completed }));
    }
  }

  // A click on a queued point only previews it; a double click projects it. Typing
  // in the form goes back to the point being written.
  let selectedId = $state<string | null>(null);
  const selected = $derived(
    $prayerQueue.find((item) => item.id === selectedId) ?? null,
  );
  $effect(() => {
    void $prayerDraft;
    selectedId = null;
  });

  // The text boxes edit the draft in place, so the store holds the same object after
  // each keystroke. A derived value that returned that very object would look
  // unchanged to Svelte, and the preview (and the Project button) would not follow
  // the typing: a copy makes every keystroke a change.
  const shown = $derived(selected ? selected.passage : { ...$prayerDraft });
  const projectable = $derived(canProject(shown));
  const queueable = $derived(canProject($prayerDraft));
  const onScreen = $derived(
    $currentPrayer !== null &&
      JSON.stringify($currentPrayer) === JSON.stringify(shown),
  );
  const isLive = (item: QueueItem) =>
    $currentPrayer !== null &&
    JSON.stringify($currentPrayer) === JSON.stringify(item.passage);

  function projectPoint(point: PrayerPoint) {
    const prayer = { ...point };
    selectPrayer(prayer);
    prayerHistory.update((h) => addToHistory(h, prayer));
  }

  function project() {
    if (projectable) projectPoint(shown);
  }

  function enqueue() {
    if (queueable) prayerQueue.add({ ...$prayerDraft });
  }

  // Loads a past point back into the form (to tweak it) and puts it on screen.
  function reproject(prayer: PrayerPoint) {
    prayerDraft.set({ ...prayer });
    projectPoint(prayer);
  }

  function next() {
    prayerDraft.update(nextPrayer);
    textArea?.focus();
  }

  function clear() {
    prayerDraft.update((p) => ({
      ...EMPTY_PRAYER,
      number: p.number,
    }));
    textArea?.focus();
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.ctrlKey && event.key === "Enter") {
      event.preventDefault();
      if (event.shiftKey) enqueue();
      else project();
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="editor" onkeydown={onKeydown}>
  <div class="form">
    <div class="field">
      <label for="prayer-number">{$t("prayerNumber")}</label>
      <div class="number">
        <button
          title={$t("prayerNumberLess")}
          onclick={() =>
            prayerDraft.update((p) => ({
              ...p,
              number: stepNumber(p.number, -1),
            }))}>−</button
        >
        <input
          id="prayer-number"
          inputmode="numeric"
          maxlength="4"
          bind:value={$prayerDraft.number}
        />
        <button
          title={$t("prayerNumberMore")}
          onclick={() =>
            prayerDraft.update((p) => ({
              ...p,
              number: stepNumber(p.number, 1),
            }))}>+</button
        >
      </div>
    </div>

    <div class="field">
      <label for="prayer-text">{$t("prayerText")}</label>
      <textarea
        id="prayer-text"
        rows="3"
        bind:this={textArea}
        bind:value={$prayerDraft.text}></textarea>
    </div>

    <div class="field">
      <label for="prayer-reference">{$t("prayerReference")}</label>
      <input
        id="prayer-reference"
        placeholder={$t("prayerReferencePlaceholder")}
        autocomplete="off"
        spellcheck="false"
        bind:value={$prayerDraft.reference}
        onfocus={ensureBible}
        onblur={tidyReference}
        onkeydown={onReferenceKeydown}
      />
      {#if missing}
        <span class="hint">{$t("prayerReferenceMissing")}</span>
      {/if}
      <VersionPicker compact />
    </div>

    <div class="field">
      <div class="field-head">
        <label for="prayer-verse">{$t("prayerVerse")}</label>
        {#if canFill}
          <button class="link" onclick={fillVerse}
            >{$t("prayerFillVerse")}</button
          >
        {/if}
      </div>
      <textarea id="prayer-verse" rows="4" bind:value={$prayerDraft.verse}
      ></textarea>
    </div>

    <div class="actions">
      <button onclick={next}>{$t("prayerNext")}</button>
      <button onclick={clear}>{$t("prayerClear")}</button>
      <span class="hint">{$t("prayerHint")}</span>
    </div>

    {#if $prayerHistory.length > 0}
      <div class="field">
        <span class="history-label">
          {$t("prayerHistory")}
          <button class="link" onclick={() => prayerHistory.set([])}
            >{$t("prayerHistoryClear")}</button
          >
        </span>
        <div class="history">
          {#each $prayerHistory as past (past.number)}
            <button
              class="chip"
              class:live={$currentPrayer !== null &&
                $currentPrayer.number === past.number}
              title={past.text}
              onclick={() => reproject(past)}
            >
              <b>{past.number}</b>
              {past.text.trim().split("\n")[0].slice(0, 22)}
            </button>
          {/each}
        </div>
      </div>
    {/if}
  </div>

  <section class="preview">
    <div class="preview-head">
      <span class="preview-label">{$t("prayerPreview")}</span>
      <span class="spacer"></span>
      <button
        disabled={!queueable}
        class="plus"
        aria-label={$t("prayerQueueAddHint")}
        title={$t("prayerQueueAddHint")}
        onclick={enqueue}>+</button
      >
      <button
        class="primary"
        class:live={onScreen}
        disabled={!projectable}
        onclick={project}>{$t("prayerProject")}</button
      >
    </div>
    <div class="stage">
      <PrayerSlide prayer={shown} />
    </div>

    <!-- What the projector shows right now. -->
    <div class="live-head">
      <span class="preview-label">{$t("live")}</span>
    </div>
    <div class="stage">
      <LiveScreen />
    </div>
  </section>

  <section class="queue">
    <QueueList
      items={$prayerQueue}
      {selectedId}
      {isLive}
      onselect={(id) => (selectedId = id)}
      onproject={(item) => projectPoint(item.passage)}
      onmove={prayerQueue.move}
      onmoveto={prayerQueue.moveTo}
      onremove={prayerQueue.remove}
      onclear={prayerQueue.clear}
    />
  </section>
</div>

<style>
  .editor {
    /* Two slides, the preview and the live one, share the column's height: each is
       as wide as half the window's height allows (16:9), and the queue takes the
       rest of the width. */
    --stage-w: max(18rem, calc((100vh - 14rem) / 2 * 16 / 9));
    flex: 1;
    min-height: 0;
    display: grid;
    grid-template-columns:
      minmax(18rem, 30rem) minmax(0, var(--stage-w))
      minmax(15rem, 1fr);
    grid-template-areas: "form preview queue";
    gap: 1.25rem;
    padding: 1rem;
    overflow: hidden;
  }

  /* Without the room for three columns the queue goes under the slides. */
  @media (max-width: 1300px) {
    .editor {
      grid-template-columns: minmax(18rem, 30rem) minmax(0, 1fr);
      grid-template-rows: auto minmax(12rem, 1fr);
      grid-template-areas:
        "form preview"
        "form queue";
      overflow-y: auto;
      scrollbar-gutter: stable;
    }
  }

  /* A narrow window stacks the sections and scrolls instead of squeezing. */
  @media (max-width: 760px) {
    .editor {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: none;
      grid-template-areas:
        "form"
        "preview"
        "queue";
      grid-auto-rows: min-content;
    }

    .queue {
      min-height: 14rem;
    }
  }

  .form {
    grid-area: form;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    min-width: 0;
    min-height: 0;
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  label,
  .preview-label {
    color: var(--muted);
    font-size: 0.8rem;
  }

  input,
  textarea,
  button {
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 0.875rem;
  }

  input,
  textarea {
    padding: 0.45rem 0.6rem;
  }

  textarea {
    resize: vertical;
  }

  input:focus-visible,
  textarea:focus-visible {
    outline: 1px solid var(--accent-focus);
    outline-offset: -1px;
  }

  .number {
    display: flex;
    gap: 0.35rem;
  }

  .number input {
    width: 3.5rem;
    text-align: center;
  }

  button {
    height: 2rem;
    padding: 0 0.75rem;
    cursor: pointer;
  }

  .number button {
    width: 2rem;
    padding: 0;
  }

  button:hover {
    border-color: var(--muted);
  }

  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .plus {
    width: 2rem;
    padding: 0;
    font-size: 1.25rem;
    line-height: 1;
  }

  .primary {
    border-color: var(--accent-line);
    background: var(--accent-fill);
    color: var(--accent);
  }

  .primary.live {
    background: transparent;
    color: var(--accent);
  }

  .hint {
    color: var(--muted);
    font-size: 0.75rem;
  }

  .field-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .history-label {
    color: var(--muted);
    font-size: 0.8rem;
  }

  .history {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    max-height: 6.5rem;
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .link {
    height: auto;
    margin-left: 0.5rem;
    padding: 0;
    border: none;
    background: none;
    color: var(--muted);
    font-size: 0.75rem;
    text-decoration: underline;
  }

  .chip {
    height: 1.6rem;
    padding: 0 0.5rem;
    font-size: 0.8rem;
    max-width: 100%;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .chip.live {
    border-color: var(--accent-line);
    color: var(--accent);
  }

  .preview {
    grid-area: preview;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    min-width: 0;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-gutter: stable;
  }

  .queue {
    grid-area: queue;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    /* Level with the top of the preview, no gap above the list. */
    --queue-gap: 0;
  }

  .stage,
  .preview-head,
  .live-head {
    flex: none;
    width: min(100%, var(--stage-w));
    margin-inline: auto;
  }

  .preview-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .preview-head button {
    min-width: 6.5rem;
  }

  .preview-head .plus {
    min-width: 0;
  }

  .spacer {
    flex: 1;
  }

  .live-head {
    margin-top: 0.5rem;
  }
</style>
