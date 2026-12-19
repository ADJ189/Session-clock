<script lang="ts">
  // Metrolist-inspired mobile browser navigation shell (< 768px / touch).
  // Features thumb-zone bottom navigation + persistent swipeable expandable
  // mini-session/audio sheet respecting env(safe-area-inset-bottom).
  export type MobileTab = "focus" | "worlds" | "atmosphere" | "stats" | "settings";

  let {
    activeTab = "focus",
    timerLabel = "25:00",
    sessionTitle = "Ready to focus",
    running = false,
    onselecttab,
    ontoggleplay,
    onexpand,
  }: {
    activeTab?: MobileTab;
    timerLabel?: string;
    sessionTitle?: string;
    running?: boolean;
    onselecttab: (tab: MobileTab) => void;
    ontoggleplay: () => void;
    onexpand?: () => void;
  } = $props();

  let dragStartY = 0;
  let expanded = $state(false);

  function handlePointerDown(e: PointerEvent) {
    dragStartY = e.clientY;
  }

  function handlePointerUp(e: PointerEvent) {
    const delta = dragStartY - e.clientY;
    if (delta > 36) {
      expanded = true;
      onexpand?.();
    } else if (delta < -36) {
      expanded = false;
    }
  }

  const tabs: Array<{ id: MobileTab; label: string }> = [
    { id: "focus", label: "Focus" },
    { id: "worlds", label: "Worlds" },
    { id: "atmosphere", label: "Sound" },
    { id: "stats", label: "Stats" },
    { id: "settings", label: "Settings" },
  ];
</script>

<div class="ml-mobile-chrome" data-expanded={expanded ? "1" : "0"}>
  <div
    class="ml-mini-sheet"
    role="region"
    aria-label="Active session bar"
    onpointerdown={handlePointerDown}
    onpointerup={handlePointerUp}
  >
    <button
      type="button"
      class="ml-mini-sheet__meta"
      onclick={() => {
        expanded = !expanded;
        if (expanded) onexpand?.();
      }}
      aria-expanded={expanded}
    >
      <span class="ml-mini-sheet__timer">{timerLabel}</span>
      <span class="ml-mini-sheet__title">{sessionTitle}</span>
    </button>
    <button
      type="button"
      class="ml-mini-sheet__play"
      onclick={ontoggleplay}
      aria-label={running ? "Pause session" : "Start session"}
    >
      {running ? "❚❚" : "▶"}
    </button>
  </div>

  <nav class="ml-bottom-nav" aria-label="Mobile navigation">
    {#each tabs as tab (tab.id)}
      <button
        type="button"
        class="ml-bottom-nav__item"
        class:active={tab.id === activeTab}
        aria-current={tab.id === activeTab ? "page" : undefined}
        onclick={() => onselecttab(tab.id)}
      >
        <span>{tab.label}</span>
      </button>
    {/each}
  </nav>
</div>
