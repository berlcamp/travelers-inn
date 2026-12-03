import { MapPin, Navigation } from "lucide-react";
import { isSet } from "@/features/settings/schemas";
import { card } from "@/components/brand/styles";
import { cn } from "@/lib/utils";

// A plain google.com/maps embed — deliberately NOT the official Maps Embed API,
// which needs an API key and a billing account. Renders nothing until an admin
// has set the coordinates at /settings, so an unconfigured install degrades
// quietly instead of showing a map of nowhere.
export function FindUs({ address, lat, lng }: { address: string; lat: string; lng: string }) {
  if (!isSet(lat) || !isSet(lng)) return null;

  const coords = `${lat},${lng}`;
  const embedSrc = `https://www.google.com/maps?q=${encodeURIComponent(coords)}&z=17&output=embed`;
  const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(coords)}`;

  return (
    <section className={cn(card, "overflow-hidden")}>
      <iframe
        src={embedSrc}
        title="Map showing Bañares Traveler's Inn"
        loading="lazy"
        referrerPolicy="no-referrer-when-downgrade"
        className="h-56 w-full border-0 sm:h-64"
      />
      <div className="flex items-center gap-4 p-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-sky-500 text-white shadow-md shadow-sky-900/15">
          <MapPin className="size-6" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-slate-900">Find us</span>
          <span className="block text-sm text-slate-500">
            {isSet(address) ? address : "Easy to reach, easy to rest"}
          </span>
        </span>
        <a
          href={directionsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="cta-gradient inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white shadow-md shadow-blue-900/15 transition-transform focus-visible:ring-4 focus-visible:ring-blue-300 focus-visible:outline-none active:scale-[0.97]"
        >
          <Navigation className="size-4" />
          <span className="hidden sm:inline">Directions</span>
          <span className="sr-only sm:hidden">Get directions</span>
        </a>
      </div>
    </section>
  );
}
