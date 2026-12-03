import Link from "next/link";
import { BedDouble, ChevronRight, Users } from "lucide-react";
import { card } from "@/components/brand/styles";
import { RoomVisual } from "./room-visual";
import { peso } from "@/features/bookings/pricing";
import type { AvailabilityOption } from "@/features/portal/repository";
import { cn } from "@/lib/utils";

export function RoomTypeCard({
  option,
  index,
  checkIn,
  checkOut,
}: {
  option: AvailabilityOption;
  index?: number;
  checkIn: string;
  checkOut: string;
}) {
  const soldOut = option.available <= 0;
  const bookHref = `/book?type=${option.id}&checkIn=${encodeURIComponent(checkIn)}&checkOut=${encodeURIComponent(checkOut)}`;

  const body = (
    <>
      <div className="relative">
        <RoomVisual
          name={option.name}
          index={index}
          imageUrl={option.imageUrl}
          className={cn("aspect-[16/9]", soldOut && "grayscale-[0.6]")}
          showName={false}
        />
        {soldOut ? (
          <span className="absolute top-3 right-3 rounded-full bg-slate-900/75 px-2.5 py-1 text-xs font-semibold text-white shadow-sm backdrop-blur">
            Fully booked
          </span>
        ) : (
          <span className="absolute top-3 right-3 rounded-full bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-white shadow-sm">
            {option.available} left
          </span>
        )}
      </div>
      <div className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-[1.05rem] font-bold text-slate-900">{option.name}</h3>
            {option.description ? (
              <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{option.description}</p>
            ) : null}
          </div>
          <p className="shrink-0 text-right">
            <span className="block text-xs text-slate-500">from</span>
            <span className="money text-lg font-bold text-blue-700">
              {peso.format(option.fromPrice)}
            </span>
          </p>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-xs font-medium text-slate-600">
          <Spec icon={Users}>Sleeps up to {option.max_occupancy}</Spec>
          <Spec icon={BedDouble}>
            {option.tiers.length} {option.tiers.length === 1 ? "rate" : "rates"}
          </Spec>
        </div>
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-100">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-slate-500">
              {soldOut ? "Not available for these dates" : "Reserve with a small deposit"}
            </p>
            <p className="font-semibold text-slate-900">
              {soldOut ? "Try other dates" : "Book this room"}
            </p>
          </div>
          <span
            className={cn(
              "grid size-11 shrink-0 place-items-center rounded-xl text-white transition-transform",
              soldOut
                ? "bg-slate-300"
                : "cta-gradient shadow-md shadow-blue-900/20 group-hover:translate-x-0.5"
            )}
          >
            <ChevronRight className="size-5" />
          </span>
        </div>
      </div>
    </>
  );

  // Sold out stays inert on purpose — a card that still navigated would
  // contradict its own "Fully booked" label.
  if (soldOut) {
    return <article className={cn(card, "h-full overflow-hidden opacity-90")}>{body}</article>;
  }

  return (
    <Link
      href={bookHref}
      aria-label={`Book ${option.name}`}
      className={cn(
        card,
        "group block h-full overflow-hidden transition-transform duration-150 focus-visible:ring-4 focus-visible:ring-blue-200 focus-visible:outline-none active:scale-[0.99]"
      )}
    >
      {body}
    </Link>
  );
}

function Spec({
  icon: Icon,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}) {
  return (
    <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-slate-100 px-2.5">
      <Icon className="size-3.5 text-slate-400" />
      {children}
    </span>
  );
}
