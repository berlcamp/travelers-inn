import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, SearchX, Users } from "lucide-react";
import { Screen, SectionTitle, TopBar } from "@/components/brand/screen";
import { card, ctaButton } from "@/components/brand/styles";
import { cn } from "@/lib/utils";
import { PortalBookingForm } from "@/features/portal/components/portal-booking-form";
import { RoomGallery } from "@/features/portal/components/room-gallery";
import {
  getPortalPaymentInfo,
  getRoomTypePublic,
  listPortalAvailability,
} from "@/features/portal/repository";
import { peso } from "@/features/bookings/pricing";
import { SITE_URL } from "@/lib/site";
import { coverOgImage, fallbackOgImage } from "@/lib/og-image";
import { fromInnClock, innFormatter } from "@/lib/inn-time";

type BookSearchParams = { type?: string; checkIn?: string; checkOut?: string };

const FALLBACK_DESCRIPTION =
  "Reserve with a small deposit and settle the rest at the front desk when you arrive.";

// A room link shared to Facebook should show THAT room, not the inn's generic
// card. Page-level `openGraph` replaces the root layout's wholesale rather than
// merging field by field, so every field is restated here — omitting one blanks
// it rather than inheriting it.
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<BookSearchParams>;
}): Promise<Metadata> {
  const sp = await searchParams;
  const roomType = sp.type ? await getRoomTypePublic(sp.type) : null;

  if (!roomType) return { title: "Complete your booking" };

  const title = roomType.name;
  const description = roomType.description?.trim() || FALLBACK_DESCRIPTION;

  // `image_url` is the cover — migration 20260726000100 keeps it synced to the
  // lowest-sort_order photo — and Supabase's getPublicUrl already made it
  // absolute, which is what crawlers require. coverOgImage additionally sizes
  // it to 1200×630 so the DIMENSIONS can be declared: without those Facebook
  // draws the card before it has measured the file, and since every shared
  // link carries the sharer's own dates, every share is a first scrape and
  // every card came out with no thumbnail. See lib/og-image.ts.
  const images = [
    coverOgImage(roomType.image_url, `${roomType.name} · Bañares Traveler's Inn`) ??
      fallbackOgImage(),
  ];

  // og:url keeps the dates the sharer had. Facebook follows it on click, and a
  // /book URL stripped of its dates renders "that room could not be found" —
  // so trimming them for tidier cache keys would break the click-through.
  const canonical = new URL("/book", SITE_URL);
  for (const [key, value] of Object.entries(sp)) {
    if (value) canonical.searchParams.set(key, value);
  }

  return {
    title,
    description,
    openGraph: {
      type: "website",
      url: canonical.toString(),
      siteName: "Bañares Traveler's Inn",
      title: `${title} · Bañares Traveler's Inn`,
      description,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} · Bañares Traveler's Inn`,
      description,
      images: images.map((i) => i.url),
    },
  };
}

const dtFmt = innFormatter({
  weekday: "short",
  month: "short",
  day: "numeric",
});
function fmtDate(local: string) {
  // `local` is a zoneless wall-clock string off the URL ("2026-09-10T13:00"),
  // so it has to be read on the INN's clock — see src/lib/inn-time.ts.
  const d = fromInnClock(local);
  return Number.isNaN(d.getTime()) ? "—" : dtFmt.format(d);
}

export default async function BookPage({
  searchParams,
}: {
  searchParams: Promise<BookSearchParams>;
}) {
  const sp = await searchParams;
  const roomType = sp.type ? await getRoomTypePublic(sp.type) : null;

  if (!roomType || !sp.checkIn || !sp.checkOut) {
    return <Unavailable message="That room could not be found. Let's find you another." />;
  }

  // The dates arrive as zoneless wall-clock strings ("2026-09-10T13:00", set
  // by SearchBar). `new Date()` on those reads them in the PROCESS's zone —
  // Asia/Manila on a laptop, UTC on the deployed server — so in production this
  // asked for availability over a window eight hours off the one the guest
  // picked, and the one the booking is actually written with. A room already
  // confirmed for that date could come back BOOKABLE: a 2–8pm block doesn't
  // overlap the shifted 9pm–8pm window, so it vanished from the conflict check.
  // The portal home page has always used fromInnClock here; this page didn't.
  // See src/lib/inn-time.ts — no zoneless string goes to `new Date()`.
  const options = await listPortalAvailability(
    fromInnClock(sp.checkIn).toISOString(),
    fromInnClock(sp.checkOut).toISOString()
  );
  const option = options.find((o) => o.id === roomType.id);

  // Only bail out for a genuinely unbookable room (bad link / no rates). Do NOT
  // gate on availability here: a successful booking triggers a server-action
  // refresh of this route, and gating would replace the confirmation screen
  // with "sold out". Availability is surfaced inside the form instead.
  if (!option || option.tiers.length === 0) {
    return <Unavailable message="That room could not be found. Let's find you another." />;
  }

  const payment = await getPortalPaymentInfo();
  const stayLabel = `${fmtDate(sp.checkIn)} → ${fmtDate(sp.checkOut)}`;

  return (
    <Screen
      wide
      hero={
        <>
          <TopBar backHref="/#rooms" backLabel="Back to rooms" title="Complete your booking" />
          <div className="mt-2">
            <p className="text-sm text-blue-100">{stayLabel}</p>
            <p className="text-[1.6rem] leading-tight font-bold tracking-tight md:text-4xl">
              {option.name}
            </p>
          </div>
        </>
      }
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-start md:gap-6">
        {/* Summary */}
        <div className={cn(card, "overflow-hidden md:sticky md:top-6")}>
          <div className="p-3 pb-0">
            <RoomGallery name={option.name} photos={option.photos} />
          </div>
          <div className="flex flex-col gap-3 p-5">
            <div className="flex items-start gap-2 text-sm text-slate-600">
              <CalendarDays className="mt-0.5 size-4 shrink-0 text-blue-600" />
              <span>{stayLabel}</span>
            </div>
            <div className="flex items-start gap-2 text-sm text-slate-600">
              <Users className="mt-0.5 size-4 shrink-0 text-blue-600" />
              <span>
                Sleeps up to {option.max_occupancy}
                {option.excess_person_rate > 0
                  ? ` · ${peso.format(option.excess_person_rate)}/head beyond ${option.base_occupancy}`
                  : ""}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
              <div className="min-w-0 flex-1">
                <p className="text-xs text-slate-500">from</p>
                <p className="money text-xl font-bold text-blue-700">
                  {peso.format(option.fromPrice)}
                </p>
              </div>
              {option.available > 0 ? (
                <span className="rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-white">
                  {option.available} available
                </span>
              ) : (
                <span className="rounded-full bg-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-600">
                  Fully booked
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Form */}
        <div className="space-y-3">
          <SectionTitle>Your stay &amp; details</SectionTitle>
          <div className={cn(card, "p-4 md:p-6")}>
            <PortalBookingForm
              option={option}
              roomTypeName={option.name}
              checkIn={sp.checkIn}
              checkOut={sp.checkOut}
              payment={payment}
            />
          </div>
        </div>
      </div>
    </Screen>
  );
}

function Unavailable({ message }: { message: string }) {
  return (
    <Screen hero={<TopBar backHref="/" backLabel="Back to rooms" title="Book a room" />}>
      <div className="flex flex-col items-center gap-3 rounded-3xl bg-white px-6 py-10 text-center ring-1 ring-slate-900/5">
        <div className="grid size-14 place-items-center rounded-2xl bg-blue-50 text-blue-600">
          <SearchX className="size-7" />
        </div>
        <h1 className="text-base font-semibold text-slate-900">Oh no</h1>
        <p className="max-w-xs text-[0.95rem] text-slate-600">{message}</p>
        <Link href="/" className={cn(ctaButton, "mt-2 h-12 w-auto")}>
          Search rooms
        </Link>
      </div>
    </Screen>
  );
}
