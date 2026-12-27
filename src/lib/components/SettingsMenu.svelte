<script lang="ts">
  import AlignToolbar from "$lib/components/AlignToolbar.svelte";
  import {
    chooseTranslation,
    translationChoice,
    translations,
  } from "$lib/stores/bible";
  import {
    addBackground,
    backgroundNames,
    backgroundUrls,
    refreshBackgrounds,
    removeBackground,
  } from "$lib/stores/backgrounds";
  import {
    setAllBackgrounds,
    setBackground,
    setBibleFontSize,
    setFooter,
    setFadeMs,
    setFooterText,
    setInset,
    slideSettings,
  } from "$lib/stores/settings";
  import {
    backgroundTitle,
    BACKGROUNDS,
    customBackground,
    BIBLE_FONT_RANGE,
    FADE_RANGE,
    INSET_MAX,
    KINDS,
    SIDES,
    type BackgroundId,
    type BuiltinBackgroundId,
  } from "$lib/settings";
  import type { BibleLanguage } from "$lib/bible";
  import {
    language,
    languages as interfaceLanguages,
    setLanguage,
    t,
    type Language,
  } from "$lib/i18n";

  // Global settings: one popup for the whole app, one section per topic.
  let open = $state(false);

  const TABS = [
    { id: "general", label: "settingsTabGeneral" },
    { id: "appearance", label: "settingsTabAppearance" },
    { id: "screen", label: "settingsTabScreen" },
    { id: "bible", label: "tabBible" },
    { id: "lyrics", label: "tabLyrics" },
  ] as const;
  let tab = $state<(typeof TABS)[number]["id"]>("appearance");
  let root = $state<HTMLDivElement>();

  function onWindowPointerDown(event: PointerEvent) {
    if (open && !root?.contains(event.target as Node)) open = false;
  }

  function onWindowKeydown(event: KeyboardEvent) {
    if (open && event.key === "Escape") open = false;
  }

  // Margins are set apart for pictures, videos and text; only text has padding.
  const SCREEN_TARGETS = [
    { id: "slides", label: "tabSlides" },
    { id: "videos", label: "tabVideos" },
    { id: "text", label: "settingsScreenText" },
  ] as const;
  let screenTarget = $state<(typeof SCREEN_TARGETS)[number]["id"]>("slides");

  const margins = <K extends "slideMargin" | "videoMargin" | "textMargin">(
    kind: K,
  ) =>
    ({
      kind,
      title: "settingsScreenMargin",
    }) as const;
  const INSET_SECTIONS = {
    slides: [margins("slideMargin")],
    videos: [margins("videoMargin")],
    text: [
      margins("textMargin"),
      {
        kind: "textPadding",
        title: "settingsTextPadding",
      },
    ],
  } as const;

  const sideLabel = {
    top: "sideTop",
    bottom: "sideBottom",
    left: "sideLeft",
    right: "sideRight",
  } as const;

  // A language is named in itself, whatever the interface is written in.
  const languageName: Record<Language, string> = {
    en: "English",
    fr: "Français",
  };

  const kindLabel = {
    prayer: "tabPrayer",
    bible: "tabBible",
    dictionary: "tabDictionary",
    lyrics: "tabLyrics",
  } as const;

  const backgroundLabel: Record<
    BuiltinBackgroundId,
    "bgGreen" | "bgChalkboard" | "bgLyrics" | "bgBlack"
  > = {
    green: "bgGreen",
    chalkboard: "bgChalkboard",
    lyrics: "bgLyrics",
    black: "bgBlack",
  };

  let backgroundError = $state<string | null>(null);

  // Runs an import or a removal and shows why it failed, if it did.
  async function withBackgrounds(action: () => Promise<void>) {
    backgroundError = null;
    try {
      await action();
    } catch (err) {
      backgroundError = (err as { message?: string }).message ?? String(err);
    }
  }

  $effect(() => {
    if (open) void withBackgrounds(refreshBackgrounds);
  });

  // Which translation EN, FR and EN + FR use. A language with a single one still
  // shows its select, so the settings always say what is on the slide.
  const languages: {
    language: BibleLanguage;
    label: "settingsEnglishTranslation" | "settingsFrenchTranslation";
  }[] = [
    { language: "en", label: "settingsEnglishTranslation" },
    { language: "fr", label: "settingsFrenchTranslation" },
  ];
</script>

<svelte:window
  onpointerdown={onWindowPointerDown}
  onkeydown={onWindowKeydown}
/>

<div class="settings" bind:this={root}>
  <button
    class="gear"
    class:active={open}
    aria-expanded={open}
    aria-label={$t("settings")}
    title={$t("settings")}
    onclick={() => (open = !open)}
  >
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path
        fill="currentColor"
        d="M19.4 13a7.6 7.6 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3.3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.6 7.6 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1l.4 2.6h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5ZM12 15.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7Z"
      />
    </svg>
  </button>
  {#if open}
    <div class="popup" role="dialog" aria-label={$t("settings")}>
      <div class="tabs" role="tablist">
        {#each TABS as { id, label } (id)}
          <button
            role="tab"
            class:active={tab === id}
            aria-selected={tab === id}
            onclick={() => (tab = id)}>{$t(label)}</button
          >
        {/each}
      </div>

      <div class="panel">
        {#if tab === "general"}
          <section>
            <label class="row">
              <span class="section-title">{$t("language")}</span>
              <select
                value={$language}
                onchange={(event) =>
                  setLanguage(event.currentTarget.value as Language)}
              >
                {#each interfaceLanguages as code (code)}
                  <option value={code}>{languageName[code]}</option>
                {/each}
              </select>
            </label>
          </section>
        {:else if tab === "appearance"}
          <section>
            <span class="section-title">{$t("settingsBackgrounds")}</span>
            {#each KINDS as kind (kind)}
              <label class="row">
                <span>{$t(kindLabel[kind])}</span>
                <select
                  value={$slideSettings.backgrounds[kind]}
                  onchange={(event) =>
                    setBackground(
                      kind,
                      event.currentTarget.value as BackgroundId,
                    )}
                >
                  {#each BACKGROUNDS as id (id)}
                    <option value={id}>{$t(backgroundLabel[id])}</option>
                  {/each}
                  {#each $backgroundNames as name (name)}
                    <option value={customBackground(name)}
                      >{backgroundTitle(name)}</option
                    >
                  {/each}
                </select>
              </label>
            {/each}

            <span class="sub-title">{$t("settingsOwnBackgrounds")}</span>
            {#each $backgroundNames as name (name)}
              <div class="own">
                <span
                  class="own-picture"
                  style:background-image={$backgroundUrls[name]
                    ? `url(${$backgroundUrls[name]})`
                    : "none"}
                ></span>
                <span class="own-name" title={backgroundTitle(name)}
                  >{backgroundTitle(name)}</span
                >
                <button
                  onclick={() => setAllBackgrounds(customBackground(name))}
                  >{$t("bgUseEverywhere")}</button
                >
                <button
                  class="own-remove"
                  aria-label={$t("bgRemove")}
                  title={$t("bgRemove")}
                  onclick={() => withBackgrounds(() => removeBackground(name))}
                  >×</button
                >
              </div>
            {/each}
            <button onclick={() => withBackgrounds(addBackground)}
              >{$t("bgAdd")}</button
            >
            {#if backgroundError}
              <span class="error">{backgroundError}</span>
            {/if}
          </section>

          <section>
            <label class="row">
              <span class="section-title">{$t("settingsTransition")}</span>
              <!-- Committed on Enter or when leaving the field: a value being
                   typed ("0.") must not be rewritten under the cursor. -->
              <input
                type="number"
                class="fade-input"
                min={FADE_RANGE.min / 1000}
                max={FADE_RANGE.max / 1000}
                step="1"
                aria-label={$t("settingsTransitionDuration")}
                title={$t("settingsTransitionDuration")}
                value={$slideSettings.fadeMs / 1000}
                onchange={(event) => {
                  const typed = event.currentTarget.valueAsNumber;
                  if (Number.isFinite(typed))
                    setFadeMs(Math.round(typed * 1000));
                  // Show what was kept (clamped, rounded), also when it did not change.
                  event.currentTarget.value = String(
                    $slideSettings.fadeMs / 1000,
                  );
                }}
              />
            </label>
          </section>

          <section>
            <span class="section-title">{$t("settingsFooter")}</span>
            <input
              type="text"
              aria-label={$t("settingsFooterText")}
              title={$t("settingsFooterHint")}
              value={$slideSettings.footerText}
              oninput={(event) => setFooterText(event.currentTarget.value)}
            />
            <div class="switches">
              {#each KINDS as kind (kind)}
                <label class="switch">
                  <input
                    type="checkbox"
                    checked={$slideSettings.footers[kind]}
                    onchange={(event) =>
                      setFooter(kind, event.currentTarget.checked)}
                  />
                  <span>{$t(kindLabel[kind])}</span>
                </label>
              {/each}
            </div>
          </section>
        {:else if tab === "screen"}
          <div class="tabs" role="tablist">
            {#each SCREEN_TARGETS as target (target.id)}
              <button
                role="tab"
                aria-selected={screenTarget === target.id}
                class:active={screenTarget === target.id}
                onclick={() => (screenTarget = target.id)}
                >{$t(target.label)}</button
              >
            {/each}
          </div>
          {#each INSET_SECTIONS[screenTarget] as { kind, title } (kind)}
            <section>
              <span class="section-title">{$t(title)}</span>
              <div class="sides">
                {#each SIDES as side (side)}
                  <label class="side {side}" title={$t(sideLabel[side])}>
                    <input
                      type="number"
                      aria-label={$t(sideLabel[side])}
                      class="fade-input"
                      min="0"
                      max={INSET_MAX[kind]}
                      step="0.5"
                      value={$slideSettings[kind][side]}
                      onchange={(event) => {
                        const typed = event.currentTarget.valueAsNumber;
                        if (Number.isFinite(typed)) setInset(kind, side, typed);
                        event.currentTarget.value = String(
                          $slideSettings[kind][side],
                        );
                      }}
                    />
                  </label>
                {/each}
                <span class="mini-screen" aria-hidden="true"></span>
              </div>
            </section>
          {/each}
        {:else if tab === "bible"}
          <section>
            <span class="section-title">{$t("settingsTranslations")}</span>
            {#each languages as { language, label } (language)}
              <label class="row">
                <span>{$t(label)}</span>
                <select
                  value={$translationChoice[language] ?? ""}
                  disabled={!translations.some(
                    (tr) => tr.language === language,
                  )}
                  onchange={(event) =>
                    chooseTranslation(language, event.currentTarget.value)}
                >
                  {#each translations.filter((tr) => tr.language === language) as translation (translation.id)}
                    <option value={translation.id}>{translation.label}</option>
                  {/each}
                </select>
              </label>
            {/each}
          </section>

          <section>
            <div class="row">
              <span class="section-title">{$t("settingsBiblePosition")}</span>
              <AlignToolbar kind="bible" />
            </div>
          </section>

          <section>
            <label class="row">
              <span class="section-title">{$t("settingsBibleTextSize")}</span>
              <!-- Committed on Enter or when leaving the field, like the fade. -->
              <input
                type="number"
                class="fade-input"
                min={BIBLE_FONT_RANGE.min}
                max={BIBLE_FONT_RANGE.max}
                step="1"
                aria-label={$t("settingsBibleFontSize")}
                title={$t("settingsBibleFontSize")}
                value={$slideSettings.bibleFontSize}
                onchange={(event) => {
                  const typed = event.currentTarget.valueAsNumber;
                  if (Number.isFinite(typed)) setBibleFontSize(typed);
                  event.currentTarget.value = String(
                    $slideSettings.bibleFontSize,
                  );
                }}
              />
            </label>
          </section>
        {:else}
          <section>
            <span class="section-title">{$t("settingsLyricsPosition")}</span>
            <AlignToolbar kind="lyrics" />
            <!-- The slide in miniature: three lines, placed as the settings say. -->
            <span
              class="lyrics-sketch"
              data-v={$slideSettings.lyricsAlign}
              aria-hidden="true"
            >
              <span class="block">
                <i></i><i class="short"></i><i></i>
              </span>
            </span>
          </section>
        {/if}
      </div>
    </div>
  {/if}
</div>

<style>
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

  .settings {
    position: relative;
  }

  .gear {
    display: grid;
    place-items: center;
    width: 2rem;
    padding: 0;
    color: var(--muted);
  }

  .gear:hover,
  .gear.active {
    color: var(--accent);
  }

  .popup {
    position: absolute;
    top: calc(100% + 0.4rem);
    right: 0;
    z-index: 10;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    box-sizing: border-box;
    width: 22rem;
    /* A fixed height: switching tab must not resize the popup. */
    height: min(30rem, calc(100vh - 5rem));
    padding: 0.75rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #1c1c1c;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.5);
  }

  .tabs {
    flex: none;
    display: flex;
  }

  .tabs button {
    flex: 1;
    padding: 0 0.25rem;
    border-radius: 0;
    font-size: 0.8rem;
  }

  .tabs button:first-child {
    border-radius: 6px 0 0 6px;
  }

  .tabs button:not(:first-child) {
    margin-left: -1px;
  }

  .tabs button:last-child {
    border-radius: 0 6px 6px 0;
  }

  .tabs button.active {
    position: relative;
    border-color: var(--accent-line);
    background: var(--accent-fill);
    color: var(--accent);
  }

  .panel {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    padding-right: 0.25rem;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-gutter: stable;
    overscroll-behavior: contain;
    /* The same thin, discreet bar as the lists of the Bible tab. */
    scrollbar-width: thin;
    scrollbar-color: #3d3d3d transparent;
  }

  /* The lyrics slide in miniature, so the position can be read at a glance. */
  .lyrics-sketch {
    display: flex;
    aspect-ratio: 16 / 9;
    padding: 10% 12%;
    border-radius: 4px;
    background: #222 url("../../assets/lyrics_bg.jpg") center / cover;
  }

  .lyrics-sketch .block {
    display: flex;
    flex-direction: column;
    gap: 4px;
    width: 100%;
    margin: auto;
  }

  .lyrics-sketch[data-v="top"] .block {
    margin-top: 0;
  }

  .lyrics-sketch[data-v="bottom"] .block {
    margin-bottom: 0;
  }

  .lyrics-sketch i {
    display: block;
    width: 85%;
    margin-inline: auto;
    height: 5px;
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.85);
  }

  .lyrics-sketch i.short {
    width: 55%;
  }

  .section-title {
    font-size: 0.85rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    font-weight: 700;
  }

  .sub-title {
    margin-top: 0.25rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--line);
    font-size: 0.75rem;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }

  /* Sections keep their height and the popup scrolls, rather than squeezing them. */
  section {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    padding: 0.75rem;
    border: 1px solid var(--line);
    border-radius: 8px;
    background: #212121;
  }

  /* Top above, left and right beside, bottom below: as on the screen itself. */
  .sides {
    display: grid;
    grid-template-columns: repeat(3, 4.5rem);
    justify-content: center;
    grid-template-areas:
      ". top ."
      "left screen right"
      ". bottom .";
    align-items: center;
    gap: 0.4rem 0.6rem;
  }

  .side input {
    box-sizing: border-box;
    width: 100%;
    text-align: center;
  }

  .side.top {
    grid-area: top;
  }

  .side.bottom {
    grid-area: bottom;
  }

  .side.left {
    grid-area: left;
  }

  .side.right {
    grid-area: right;
  }

  .mini-screen {
    grid-area: screen;
    box-sizing: border-box;
    height: 2rem;
    border: 2px solid var(--muted);
    border-radius: 4px;
    opacity: 0.5;
  }

  .switches {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }

  .switch {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.875rem;
  }

  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    font-size: 0.875rem;
  }

  /* A long name (a background is named after its file) is cut short instead of
     stretching the list past the popup. */
  select {
    min-width: 0;
    max-width: 60%;
    text-overflow: ellipsis;
    height: 2rem;
    padding: 0 0.5rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 0.8rem;
  }

  input[type="text"],
  input[type="number"] {
    height: 2rem;
    padding: 0 0.5rem;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--surface);
    color: var(--text);
    font: inherit;
    font-size: 0.875rem;
  }

  .fade-input {
    width: 5rem;
  }

  input[type="text"]:focus-visible,
  input[type="number"]:focus-visible {
    outline: 1px solid var(--accent-focus);
    outline-offset: -1px;
  }

  input[type="checkbox"] {
    width: 1.1rem;
    height: 1.1rem;
    accent-color: var(--accent-muted);
  }

  .field-label {
    color: var(--muted);
    font-size: 0.8rem;
  }

  .own {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .own-picture {
    flex: none;
    width: 3.5rem;
    aspect-ratio: 16 / 9;
    border-radius: 3px;
    background: #000 center / cover no-repeat;
  }

  .own-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    font-size: 0.8rem;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .own button {
    flex: none;
    font-size: 0.75rem;
  }

  .own .own-remove {
    width: 2rem;
    padding: 0;
    font-size: 1rem;
  }

  .error {
    color: #ff6b6b;
    font-size: 0.8rem;
  }
</style>
