/**
 * Repeated surfaces as class strings — the car-rental project's vocabulary —
 * so a <button>, <a> and <label> can wear the same look without a polymorphic
 * wrapper. Banking-app scale: 24px card radius, one blue for anything
 * pressable, white-on-glass pills in the blue hero.
 */
export const card =
  "rounded-3xl bg-white ring-1 ring-slate-900/5 shadow-[0_1px_2px_rgb(15_23_42/0.04),0_12px_32px_-16px_rgb(15_58_158/0.22)]";

export const ctaButton =
  "cta-gradient inline-flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold text-white shadow-lg shadow-blue-900/20 transition-[transform,opacity,filter] duration-150 hover:brightness-110 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-45 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300";

export const heroIconButton =
  "grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/12 text-white ring-1 ring-white/20 transition-colors hover:bg-white/20 active:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

export const heroPill =
  "inline-flex h-11 cursor-pointer items-center gap-2 rounded-full bg-white/12 px-4 text-sm font-medium text-white ring-1 ring-white/20 transition-colors hover:bg-white/20 active:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white";

/** An icon in a tinted rounded square — the "icon tile" every list row uses. */
export const iconTile =
  "grid size-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700";
