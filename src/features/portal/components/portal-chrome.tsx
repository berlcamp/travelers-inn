import Link from "next/link";
import { LogIn, MapPin } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { heroPill } from "@/components/brand/styles";
import { cn } from "@/lib/utils";

/** The portal's top row on the blue: brand on the left, staff sign-in pill. */
export function PortalTopRow() {
  return (
    <div className="flex h-16 items-center gap-3">
      <div className="min-w-0 flex-1">
        <Logo />
      </div>
      <Link
        href="/login"
        className={cn(heroPill, "px-3 sm:px-4")}
        aria-label="Staff sign in"
        title="Staff sign in"
      >
        <LogIn className="size-4" />
        <span className="hidden sm:inline">Staff sign in</span>
      </Link>
    </div>
  );
}

/** Small print under the sheet — on a laptop it sits on the blue. */
export function PortalFooter({ address }: { address?: string | null }) {
  return (
    <footer className="px-5 pt-6 pb-[max(env(safe-area-inset-bottom),1.5rem)] text-center text-xs text-slate-500 md:text-blue-100/80">
      {address ? (
        <p className="mb-1 inline-flex items-center gap-1.5">
          <MapPin className="size-3.5" /> {address}
        </p>
      ) : null}
      <p>{`© ${new Date().getFullYear()} Bañares Traveler's Inn. All rights reserved.`}</p>
    </footer>
  );
}
