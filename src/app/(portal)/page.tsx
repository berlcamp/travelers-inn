import type { Metadata } from "next";
import { BedDouble, CalendarCheck2, Clock, ShieldCheck, Upload, Wallet } from "lucide-react";
import { HeroChip, Screen, SectionTitle } from "@/components/brand/screen";
import { card } from "@/components/brand/styles";
import { PortalFooter, PortalTopRow } from "@/features/portal/components/portal-chrome";
import { isSet } from "@/features/settings/schemas";
import { cn } from "@/lib/utils";
import { SearchBar } from "@/features/portal/components/search-bar";
import { RoomTypeCard } from "@/features/portal/components/room-type-card";
import { FindUs } from "@/features/portal/components/find-us";
import { listPortalAvailability } from "@/features/portal/repository";
import { getPublicSettings } from "@/features/settings/repository";
import {
  INN_ARRIVAL_HOUR,
  fromInnClock,
  innAddDays,
  innAtHour,
  innClockValue,
  innFormatter,
} from "@/lib/inn-time";
import { CHECK_OUT_HOUR } from "@/features/bookings/pricing";

export const metadata: Metadata = {
  title: "Book your stay",
  description:
    "Comfortable rooms at Bañares Traveler's Inn — book in seconds, any hour of the day.",
};

// Guest-facing dates are the INN's dates — "tonight" is tonight in Bayugan,
// not in the server's zone or the guest's. See src/lib/inn-time.ts.
function localToISO(local: string): string {
  return fromInnClock(local).toISOString();
}
// The window an unsearched visit is quoted for. This used to arrive at 14:00
// while SearchBar, the booking form and the staff availability page all used
// 13:00 — so the card advertised a count for an hour the booking would never
// occupy, and anything ending between 1 and 2 PM was invisible to it. The
// hours are named now (INN_ARRIVAL_HOUR / CHECK_OUT_HOUR) so the four surfaces
// cannot disagree again.
function defaultWindow() {
  const ci = innAtHour(new Date(), INN_ARRIVAL_HOUR);
  const co = innAtHour(innAddDays(ci, 1), CHECK_OUT_HOUR);
  return { checkIn: innClockValue(ci), checkOut: innClockValue(co) };
}

export default async function PortalHome({
  searchParams,
}: {
  searchParams: Promise<{ checkIn?: string; checkOut?: string }>;
}) {
  const sp = await searchParams;
  const searched = Boolean(sp.checkIn && sp.checkOut);

  const win = searched ? { checkIn: sp.checkIn!, checkOut: sp.checkOut! } : defaultWindow();
  const [options, settings] = await Promise.all([
    listPortalAvailability(localToISO(win.checkIn), localToISO(win.checkOut)),
    getPublicSettings(),
  ]);

  const deposit = Number(settings.deposit_percent);

  return (
    <Screen
      wide
      hero={
        <>
          <PortalTopRow />
          <div className="mt-6 md:mt-10">
            <p className="text-sm font-medium text-blue-100">Rest easy, arrive anytime</p>
            <h1 className="mt-1 text-[1.9rem] leading-[1.15] font-bold tracking-tight md:text-5xl">
              A warm room waiting,
              <br className="md:hidden" /> whenever you travel.
            </h1>
            <p className="mt-3 max-w-md text-[0.95rem] text-blue-100/90">
              Nightly stays and short day-use rooms in the heart of town. Pick your dates, see what
              is free, and reserve with a small deposit.
            </p>
          </div>
          <div className="mt-5 flex [scrollbar-width:none] gap-2 overflow-x-auto pb-1 text-xs font-medium text-blue-50">
            <HeroChip icon={Clock}>24-hour front desk</HeroChip>
            <HeroChip icon={Wallet}>
              {Number.isFinite(deposit) && deposit > 0 ? `${deposit}% deposit` : "Small deposit"}
            </HeroChip>
            <HeroChip icon={ShieldCheck}>Balance on arrival</HeroChip>
          </div>
        </>
      }
      footer={<PortalFooter address={isSet(settings.inn_address) ? settings.inn_address : null} />}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] md:grid-rows-[auto_1fr] md:items-start md:gap-6">
        <div className="md:col-start-1 md:row-start-1">
          <SearchBar defaults={{ checkIn: sp.checkIn, checkOut: sp.checkOut }} />
        </div>

        <section
          id="rooms"
          className="scroll-mt-6 space-y-3 md:col-start-2 md:row-span-2 md:row-start-1"
        >
          <div className="flex items-end justify-between gap-3 px-1 pt-2">
            <div>
              <h2 className="text-sm font-semibold text-slate-500">
                {searched ? "Available for your dates" : "Our rooms"}
              </h2>
              <p className="text-xs text-slate-400">
                {searched
                  ? `${windowLabel(win.checkIn, win.checkOut)}`
                  : "Tonight, 1 PM → noon tomorrow"}
              </p>
            </div>
            <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 ring-1 ring-slate-200">
              {options.length} room {options.length === 1 ? "type" : "types"}
            </span>
          </div>

          {options.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-3xl bg-white px-6 py-10 text-center ring-1 ring-slate-900/5">
              <div className="grid size-14 place-items-center rounded-2xl bg-blue-50 text-blue-600">
                <BedDouble className="size-7" />
              </div>
              <p className="text-base font-semibold text-slate-900">No rooms match that search</p>
              <p className="max-w-xs text-[0.95rem] text-slate-600">Try different dates.</p>
            </div>
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2">
              {options.map((option, i) => (
                <li key={option.id}>
                  <RoomTypeCard
                    option={option}
                    index={i}
                    checkIn={win.checkIn}
                    checkOut={win.checkOut}
                  />
                </li>
              ))}
            </ul>
          )}

          <FindUs
            address={settings.inn_address}
            lat={settings.inn_map_lat}
            lng={settings.inn_map_lng}
          />
        </section>

        {/* After the rooms on a phone, so the rooms come straight after the search. */}
        <div className="space-y-4 md:col-start-1 md:row-start-2">
          <SectionTitle>How booking works</SectionTitle>
          <ol className={cn(card, "divide-y divide-slate-100")}>
            {[
              {
                icon: CalendarCheck2,
                title: "Choose your dates",
                text: "Check-in from 1 PM, out by noon.",
              },
              {
                icon: BedDouble,
                title: "Pick an available room",
                text: "Only rooms free on your dates are bookable.",
              },
              {
                icon: Upload,
                title: "Pay the deposit & upload proof",
                text: "GCash or bank. We confirm your booking.",
              },
            ].map((step, i) => (
              <li key={step.title} className="flex items-center gap-4 p-4">
                <span className="relative grid size-12 shrink-0 place-items-center rounded-2xl bg-blue-50 text-blue-700">
                  <step.icon className="size-6" />
                  <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-blue-600 text-[0.65rem] font-bold text-white ring-2 ring-white">
                    {i + 1}
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-slate-900">{step.title}</span>
                  <span className="block text-sm text-slate-500">{step.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Screen>
  );
}

const labelFmt = innFormatter({ weekday: "short", month: "short", day: "numeric" });
function windowLabel(checkIn: string, checkOut: string) {
  const a = fromInnClock(checkIn);
  const b = fromInnClock(checkOut);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return "";
  return `${labelFmt.format(a)} → ${labelFmt.format(b)}`;
}
