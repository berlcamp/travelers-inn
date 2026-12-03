import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * One screen: a blue hero on top, a pale sheet sliding up over it. On a phone
 * that's the whole viewport; on a laptop the whole page turns blue and the
 * sheet becomes a wide rounded panel — the same app, given room.
 */
export function Screen({
  hero,
  children,
  wide = false,
  footer,
}: {
  hero: React.ReactNode;
  children: React.ReactNode;
  wide?: boolean;
  footer?: React.ReactNode;
}) {
  return (
    <div className="screen-page min-h-svh">
      <div
        className={cn(
          "mx-auto flex min-h-svh w-full max-w-md flex-col md:min-h-0 md:px-8 md:pt-6 md:pb-12",
          wide ? "md:max-w-6xl" : "md:max-w-2xl"
        )}
      >
        <header className="brand-gradient screen-hero px-5 pt-[max(env(safe-area-inset-top),0.75rem)] pb-12 text-white md:px-2 md:pb-8">
          {hero}
        </header>
        <main className="sheet relative -mt-7 flex-1 rounded-t-[1.75rem] px-4 pt-5 pb-[max(env(safe-area-inset-bottom),2.5rem)] md:mt-0 md:flex-none md:rounded-[2rem] md:p-8 md:shadow-2xl md:shadow-blue-950/30">
          <div className="rise-in space-y-4">{children}</div>
        </main>
        {footer}
      </div>
    </div>
  );
}

export function TopBar({
  backHref,
  backLabel = "Back",
  title,
  action,
}: {
  backHref?: string;
  backLabel?: string;
  title: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex h-14 items-center gap-1">
      {backHref && (
        <Link
          href={backHref}
          aria-label={backLabel}
          className="-ml-2.5 grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none active:bg-white/20"
        >
          <ChevronLeft className="size-7" strokeWidth={2.25} />
        </Link>
      )}
      <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{title}</h1>
      {action}
    </div>
  );
}

export function SectionTitle({
  children,
  className,
  as: Tag = "h2",
}: {
  children: React.ReactNode;
  className?: string;
  as?: "h2" | "h3" | "p";
}) {
  return (
    <Tag className={cn("px-1 pt-2 text-sm font-semibold text-slate-500", className)}>
      {children}
    </Tag>
  );
}

/** A frosted chip for the hero: icon + short reassurance. */
export function HeroChip({
  icon: Icon,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full bg-white/10 px-3 ring-1 ring-white/20">
      <Icon className="size-3.5" />
      {children}
    </span>
  );
}
