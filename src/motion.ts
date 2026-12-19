// ── Micro-interactions (Native Web Animations API) ───────────────────────
// Zero-dependency replacement for anime.js using native element.animate(),
// CSS compositor transforms/opacity, and rAF for numeric tweens. Every export
// respects reduced motion and fails silently when WAAPI is unavailable.

const EASE_OUT_QUAD = "cubic-bezier(0.25, 0.46, 0.45, 0.94)";
const EASE_IN_QUAD = "cubic-bezier(0.55, 0.085, 0.68, 0.53)";
const EASE_OUT_CUBIC = "cubic-bezier(0.215, 0.61, 0.355, 1)";
const EASE_OUT_BACK = "cubic-bezier(0.34, 1.4, 0.64, 1)";
const EASE_OUT_ELASTIC = "cubic-bezier(0.22, 1.35, 0.36, 1)";

/** Kept as a no-op so legacy callers stay safe while anime.js is gone. */
export function preloadAnime(): void {}

/** Mirrors the app's own reduce-motion setting (Settings toggle + OS preference). */
export function reducedMotion(): boolean {
  try {
    return (
      localStorage.getItem("sc_reduce_motion") === "1" ||
      (typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    );
  } catch {
    return false;
  }
}

function waapi(
  el: Element,
  keyframes: Keyframe[],
  options: KeyframeAnimationOptions,
): Animation | null {
  try {
    if (typeof (el as HTMLElement).animate !== "function") return null;
    return (el as HTMLElement).animate(keyframes, options);
  } catch {
    return null;
  }
}

/** Elastic "pop" — used when a theme/world swatch or card becomes active. */
export async function popIn(el: Element | null | undefined): Promise<void> {
  if (!el || reducedMotion()) return;
  waapi(
    el,
    [{ transform: "scale(0.86)" }, { transform: "scale(1)" }],
    { duration: 480, easing: EASE_OUT_ELASTIC },
  );
}

/** Staggered fade + rise — used when a settings pane / modal body is rebuilt. */
export async function staggerIn(
  container: Element | null | undefined,
  selector: string,
): Promise<void> {
  if (!container || reducedMotion()) return;
  const items = container.querySelectorAll(selector);
  if (!items.length) return;
  items.forEach((item, i) => {
    waapi(
      item,
      [
        { opacity: 0, transform: "translateY(10px)" },
        { opacity: 1, transform: "translateY(0)" },
      ],
      {
        duration: 360,
        delay: Math.min(30 + i * 26, 420),
        easing: EASE_OUT_QUAD,
        fill: "both",
      },
    );
  });
}

/** Soft spring bounce — used for toast entrances. */
export async function bounceIn(el: Element | null | undefined): Promise<void> {
  if (!el || reducedMotion()) return;
  waapi(
    el,
    [
      { transform: "translateY(16px) scale(0.94)" },
      { transform: "translateY(0) scale(1)" },
    ],
    { duration: 420, easing: EASE_OUT_BACK },
  );
}

/**
 * Splash-screen exit — deliberate dismissal where the mark eases up and out
 * while the screen softens and fades. Falls back cleanly to `.splash-hide`.
 */
export async function splashExit(
  screenEl: Element | null | undefined,
  markEl: Element | null | undefined,
): Promise<void> {
  if (!screenEl || reducedMotion()) return;
  const host = screenEl as HTMLElement;
  host.style.transition = "none";
  if (markEl) {
    waapi(
      markEl,
      [
        { transform: "translateY(0) scale(1)", opacity: 1 },
        { transform: "translateY(-14px) scale(0.92)", opacity: 0 },
      ],
      { duration: 420, easing: EASE_IN_QUAD, fill: "forwards" },
    );
  }
  const anim = waapi(
    host,
    [
      { transform: "scale(1)", filter: "blur(0px)", opacity: 1 },
      { transform: "scale(1.04)", filter: "blur(6px)", opacity: 0 },
    ],
    { duration: 460, delay: 60, easing: EASE_OUT_QUAD, fill: "forwards" },
  );
  if (!anim) {
    host.style.transition = "";
  }
}

/** GitHub "star us" celebration — avatar ring sweep + outward star burst. */
export async function githubCelebration(
  anchorEl: Element | null | undefined,
): Promise<void> {
  if (!anchorEl || reducedMotion()) return;

  const ring = document.querySelector<SVGCircleElement>(
    ".gh-avatar-ring circle",
  );
  if (ring) {
    const len = ring.getTotalLength ? ring.getTotalLength() : 289;
    ring.style.strokeDasharray = `${len}`;
    ring.style.strokeDashoffset = `${len}`;
    waapi(
      ring,
      [{ strokeDashoffset: len }, { strokeDashoffset: 0 }],
      { duration: 900, delay: 120, easing: EASE_OUT_CUBIC, fill: "forwards" },
    );
  }

  const rect = anchorEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const layer = document.createElement("div");
  layer.className = "gh-star-burst-layer";
  layer.style.cssText =
    "position:fixed;inset:0;z-index:9500;pointer-events:none;";
  document.body.appendChild(layer);

  const STAR_PATH =
    "M12 2.5l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.9-6.3 3.9 1.7-7L2 9.7l7.1-.6z";
  const count = 12;
  let longest = 0;

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    const dist = 90 + Math.random() * 70;
    const dx = Math.cos(angle) * dist;
    const dy = Math.sin(angle) * dist;
    const rot = (Math.random() > 0.5 ? 1 : -1) * (180 + Math.random() * 180);
    const delay = i * 18;
    const duration = 1000;
    longest = Math.max(longest, delay + duration);

    const svgNS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "14");
    svg.setAttribute("height", "14");
    const path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", STAR_PATH);
    path.setAttribute("fill", i % 2 === 0 ? "#f8d34a" : "#ffffff");
    svg.appendChild(path);
    svg.style.cssText = `position:absolute;left:${cx}px;top:${cy}px;transform:translate(-50%,-50%);opacity:0;`;
    layer.appendChild(svg);

    waapi(
      svg,
      [
        {
          transform: "translate(-50%, -50%) translate(0px, 0px) scale(0.3) rotate(0deg)",
          opacity: 0,
        },
        {
          transform: `translate(-50%, -50%) translate(${dx * 0.4}px, ${dy * 0.4}px) scale(1.2) rotate(${rot * 0.4}deg)`,
          opacity: 1,
          offset: 0.25,
        },
        {
          transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(0.6) rotate(${rot}deg)`,
          opacity: 0,
        },
      ],
      { duration, delay, easing: EASE_OUT_CUBIC, fill: "forwards" },
    );
  }

  window.setTimeout(() => layer.remove(), longest + 60);
}

/** Spotlight-style modal pop — blur + scale entrance. */
export async function modalSpotlightIn(
  modalEl: Element | null | undefined,
): Promise<void> {
  if (!modalEl || reducedMotion()) return;
  waapi(
    modalEl,
    [
      { transform: "scale(0.92)", filter: "blur(6px)", opacity: 0 },
      { transform: "scale(1)", filter: "blur(0px)", opacity: 1 },
    ],
    { duration: 420, easing: EASE_OUT_CUBIC },
  );
}

/** Count up a stat number from 0 to a target integer with easeOutExpo. */
export async function countUp(
  el: Element | null | undefined,
  to: number,
): Promise<void> {
  if (!el) return;
  if (reducedMotion() || to === 0 || typeof requestAnimationFrame !== "function") {
    el.textContent = String(to);
    return;
  }
  const duration = 900;
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
    el.textContent = String(Math.round(to * eased));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** World Finder — "frame-to-world" selection reveal iris. */
export function themeFinderReveal(
  origin: DOMRect | null,
  accent: string,
): void {
  if (reducedMotion()) return;
  const layer = document.createElement("div");
  layer.className = "tl-reveal";
  const x = origin ? origin.left + origin.width / 2 : window.innerWidth / 2;
  const y = origin ? origin.top + origin.height / 2 : window.innerHeight / 2;
  layer.style.setProperty("--tl-reveal-x", `${x}px`);
  layer.style.setProperty("--tl-reveal-y", `${y}px`);
  layer.style.setProperty("--tl-reveal-accent", accent);
  document.body.appendChild(layer);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => layer.classList.add("is-active"));
  });
  window.setTimeout(() => layer.remove(), 700);
}

/**
 * Press-and-hold-to-confirm for destructive actions (pointer + keyboard).
 * Supports Space/Enter hold as well as pointerdown/up with WAAPI snap-back.
 */
export function bindHoldToConfirm(
  btn: HTMLElement,
  onConfirm: () => void,
  opts: { duration?: number; onStart?: () => void; onCancel?: () => void } = {},
): void {
  const duration = opts.duration ?? 800;
  const fill = btn.querySelector<HTMLElement>(".hold-confirm-fill");
  if (!fill) return;
  let raf = 0,
    startT = 0,
    curP = 0,
    active = false;

  const setFill = (p: number) => {
    curP = p;
    fill.style.transform = `scaleX(${Math.max(0, Math.min(1, p))})`;
  };

  const finish = () => {
    active = false;
    btn.classList.remove("holding");
    btn.classList.add("hold-confirmed");
    setTimeout(() => {
      btn.classList.remove("hold-confirmed");
      setFill(0);
    }, 300);
    onConfirm();
  };

  const step = (ts: number) => {
    if (!active) return;
    const p = (ts - startT) / duration;
    setFill(p);
    if (p >= 1) {
      finish();
      return;
    }
    raf = requestAnimationFrame(step);
  };

  const cancel = () => {
    if (!active) return;
    active = false;
    cancelAnimationFrame(raf);
    btn.classList.remove("holding");
    const from = curP;
    setFill(0);
    if (!reducedMotion() && from > 0) {
      waapi(
        fill,
        [{ transform: `scaleX(${from})` }, { transform: "scaleX(0)" }],
        { duration: 240, easing: EASE_OUT_QUAD },
      );
    }
    opts.onCancel?.();
  };

  const begin = () => {
    if (active || (btn as HTMLButtonElement).disabled) return;
    active = true;
    btn.classList.add("holding");
    startT = performance.now();
    opts.onStart?.();
    raf = requestAnimationFrame(step);
  };

  btn.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    begin();
  });
  btn.addEventListener("pointerup", cancel);
  btn.addEventListener("pointerleave", cancel);
  btn.addEventListener("pointercancel", cancel);
  btn.addEventListener("keydown", (e) => {
    if ((e.key === " " || e.key === "Enter") && !e.repeat) {
      e.preventDefault();
      begin();
    }
  });
  btn.addEventListener("keyup", (e) => {
    if (e.key === " " || e.key === "Enter") cancel();
  });
  btn.addEventListener("blur", cancel);
  btn.addEventListener("click", (e) => e.preventDefault());
}
