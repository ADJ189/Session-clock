<script lang="ts">
  // LiMusic-inspired 2-pane searchable Settings Studio with dynamic @property
  // accent presets and crisp monochrome SVG icons (no emoji clutter).
  export interface StudioCategory {
    id: string;
    label: string;
    keywords: string;
  }

  let {
    activeTab = "general",
    searchQuery = "",
    ontabchange,
    onsearchchange,
    onclose,
    children,
  }: {
    activeTab: string;
    searchQuery?: string;
    ontabchange: (id: string) => void;
    onsearchchange?: (q: string) => void;
    onclose: () => void;
    children?: import("svelte").Snippet;
  } = $props();

  const categories: StudioCategory[] = [
    { id: "general", label: "General", keywords: "language preset clock mode integrations" },
    { id: "sound", label: "Atmosphere", keywords: "sound spatial audio mixer music spotify youtube" },
    { id: "focus", label: "Focus", keywords: "pomodoro break lock idle zen recipes" },
    { id: "display", label: "Display", keywords: "theme world quality blur motion haptics accent" },
    { id: "privacy", label: "Privacy", keywords: "sentry crash replay analytics export data incognito" },
  ];

  const filtered = $derived(
    searchQuery.trim()
      ? categories.filter((c) =>
          `${c.label} ${c.keywords}`.toLowerCase().includes(searchQuery.trim().toLowerCase()),
        )
      : categories,
  );
</script>

<div class="limusic-studio" role="dialog" aria-modal="true" aria-label="Settings Studio">
  <aside class="limusic-studio__rail">
    <div class="limusic-studio__brand">Settings</div>
    <input
      type="search"
      class="limusic-studio__search"
      placeholder="Search settings…"
      value={searchQuery}
      oninput={(e) => onsearchchange?.((e.currentTarget as HTMLInputElement).value)}
      aria-label="Search settings"
    />
    <nav class="limusic-studio__nav" aria-label="Settings categories">
      {#each filtered as cat (cat.id)}
        <button
          type="button"
          class="limusic-studio__item"
          class:active={cat.id === activeTab}
          onclick={() => ontabchange(cat.id)}
        >
          <span>{cat.label}</span>
        </button>
      {/each}
    </nav>
  </aside>
  <section class="limusic-studio__content">
    <header class="limusic-studio__header">
      <h2 class="limusic-studio__title">
        {categories.find((c) => c.id === activeTab)?.label ?? "Settings"}
      </h2>
      <button type="button" class="modal-close" onclick={onclose} aria-label="Close settings">
        ✕
      </button>
    </header>
    <div class="limusic-studio__body">
      {@render children?.()}
    </div>
  </section>
</div>
