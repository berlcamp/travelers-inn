"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MoreHorizontal } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import type { UserRole } from "@/lib/auth/roles";
import { cn } from "@/lib/utils";
import { ADMIN, FRONT_DESK, isActive, visibleFor, type NavItem } from "./nav-items";

/** Laptop: every destination as a pill on the blue, the current one white. */
export function StaffPills({ roles }: { roles: UserRole[] }) {
  const pathname = usePathname();
  const frontDesk = visibleFor(roles, FRONT_DESK);
  const admin = visibleFor(roles, ADMIN);

  const pill = (item: NavItem) => {
    const active = isActive(pathname, item.href);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-3.5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
          active
            ? "bg-white text-blue-800 shadow-md shadow-blue-950/20"
            : "text-blue-50 hover:bg-white/10"
        )}
      >
        <item.icon className="size-4" />
        {item.title}
      </Link>
    );
  };

  return (
    <nav
      aria-label="Staff"
      className="-mx-1 hidden [scrollbar-width:none] items-center gap-1 overflow-x-auto px-1 pb-1 md:flex"
    >
      {frontDesk.map(pill)}
      {admin.length > 0 ? (
        <>
          <span aria-hidden className="mx-2 h-5 w-px shrink-0 bg-white/25" />
          {admin.map(pill)}
        </>
      ) : null}
    </nav>
  );
}

/**
 * Phone: a fixed bottom tab bar, like a banking app. Four destinations fit at
 * thumb size; the rest live behind "More", in a sheet that rises from the bar.
 */
export function StaffTabBar({ roles }: { roles: UserRole[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const all = [...visibleFor(roles, FRONT_DESK), ...visibleFor(roles, ADMIN)];
  const primary = all.slice(0, 4);
  const rest = all.slice(4);
  const moreActive = rest.some((item) => isActive(pathname, item.href));

  const tab = (
    key: string,
    label: string,
    Icon: React.ElementType,
    active: boolean,
    content: { href: string } | { onClick: () => void }
  ) => {
    const cls = cn(
      "flex h-16 w-full cursor-pointer flex-col items-center justify-center gap-1 text-[0.7rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-300",
      active ? "text-blue-700" : "text-slate-500 hover:text-slate-700"
    );
    const inner = (
      <>
        <span
          className={cn(
            "grid h-8 w-14 place-items-center rounded-full transition-colors",
            active && "bg-blue-50"
          )}
        >
          <Icon className="size-5" strokeWidth={active ? 2.4 : 2} />
        </span>
        {label}
      </>
    );
    return (
      <li key={key}>
        {"href" in content ? (
          <Link href={content.href} aria-current={active ? "page" : undefined} className={cls}>
            {inner}
          </Link>
        ) : (
          <button type="button" onClick={content.onClick} aria-haspopup="dialog" className={cls}>
            {inner}
          </button>
        )}
      </li>
    );
  };

  return (
    <>
      <nav
        aria-label="Staff"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden print:hidden"
      >
        <ul
          className="mx-auto grid max-w-md"
          style={{
            gridTemplateColumns: `repeat(${primary.length + (rest.length ? 1 : 0)}, minmax(0, 1fr))`,
          }}
        >
          {primary.map((item) =>
            tab(item.href, item.short ?? item.title, item.icon, isActive(pathname, item.href), {
              href: item.href,
            })
          )}
          {rest.length > 0
            ? tab("more", "More", MoreHorizontal, moreActive, { onClick: () => setOpen(true) })
            : null}
        </ul>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-[1.75rem] px-3 pt-2 pb-[max(env(safe-area-inset-bottom),1.25rem)]"
        >
          <div aria-hidden className="mx-auto mt-1 h-1.5 w-10 rounded-full bg-slate-200" />
          <SheetHeader className="px-2 pb-1">
            <SheetTitle className="text-base font-semibold text-slate-900">More</SheetTitle>
          </SheetHeader>
          <ul className="grid grid-cols-3 gap-2">
            {rest.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-24 flex-col items-center justify-center gap-2 rounded-2xl p-3 text-center text-xs font-semibold transition-colors focus-visible:ring-4 focus-visible:ring-blue-200 focus-visible:outline-none",
                      active
                        ? "bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                        : "bg-slate-50 text-slate-700 hover:bg-slate-100"
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-11 place-items-center rounded-xl",
                        active
                          ? "cta-gradient text-white"
                          : "bg-white text-blue-700 ring-1 ring-slate-200"
                      )}
                    >
                      <item.icon className="size-5" />
                    </span>
                    {item.title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>
    </>
  );
}
