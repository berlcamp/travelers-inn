import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * The inn's mark on a white tile, name and a small tagline beside it — sits
 * on the blue hero, so the type is white and the tagline a pale blue.
 */
export function Logo({
  href = "/",
  tagline = "Rooms & Reservations",
  className,
}: {
  href?: string;
  tagline?: string;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "flex min-w-0 items-center gap-2.5 rounded-xl text-white focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none",
        className
      )}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white shadow-lg shadow-blue-950/30">
        <Image src="/logo-mark.png" alt="" width={64} height={64} className="size-7" priority />
      </span>
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-[0.95rem] font-bold tracking-tight">
          Bañares Traveler&apos;s Inn
        </span>
        <span className="block truncate text-[0.7rem] font-medium text-blue-100">{tagline}</span>
      </span>
    </Link>
  );
}
