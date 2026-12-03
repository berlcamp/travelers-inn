import { BedDouble } from "lucide-react";
import { cn } from "@/lib/utils";

// Blue-family palettes from the car-rental look — no photo yet, so each room
// type gets a distinct, deterministic gradient keyed off its position or name.
const PALETTES = [
  "from-[#1f5fe0] to-[#071d4f]", // brand
  "from-[#0ea5e9] to-[#0f3a9e]", // sky
  "from-[#4f8bff] to-[#1e3a8a]", // periwinkle
  "from-[#0891b2] to-[#0f3a9e]", // cyan
  "from-[#6366f1] to-[#1e1b4b]", // indigo
];

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

export function RoomVisual({
  name,
  index,
  imageUrl,
  className,
  showName = true,
}: {
  name: string;
  // When rendered in a list, pass the position so adjacent cards differ;
  // standalone (e.g. the booking page) falls back to a name hash.
  index?: number;
  // Real cover photo, when the room type has one; otherwise a gradient stands in.
  imageUrl?: string | null;
  className?: string;
  /** Overlay the name on the visual. Off where the card prints it below. */
  showName?: boolean;
}) {
  if (imageUrl) {
    return (
      <div className={cn("relative flex items-end overflow-hidden text-white", className)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={name}
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
        />
        {showName ? (
          <>
            <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
            <span className="relative p-4 text-lg leading-tight font-bold drop-shadow-sm">
              {name}
            </span>
          </>
        ) : null}
      </div>
    );
  }

  const palette = PALETTES[(index ?? hash(name)) % PALETTES.length];
  return (
    <div
      className={cn(
        "relative flex items-end overflow-hidden bg-gradient-to-br text-white",
        palette,
        className
      )}
    >
      {/* Soft light bloom + grain for depth. */}
      <div className="absolute -top-8 -right-6 size-32 rounded-full bg-white/20 blur-2xl" />
      <div className="absolute inset-0 [background-image:radial-gradient(circle_at_1px_1px,white_1px,transparent_0)] [background-size:14px_14px] opacity-[0.15]" />
      <BedDouble
        className={
          showName
            ? "absolute top-4 right-4 size-5 text-white/70"
            : "absolute top-1/2 left-1/2 size-12 -translate-x-1/2 -translate-y-1/2 text-white/80"
        }
      />
      {showName ? (
        <span className="relative p-4 text-lg leading-tight font-bold drop-shadow-sm">{name}</span>
      ) : null}
    </div>
  );
}
