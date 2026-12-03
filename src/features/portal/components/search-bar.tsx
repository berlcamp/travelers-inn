"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Loader2 } from "lucide-react";
import { card, ctaButton } from "@/components/brand/styles";
import { INN_ARRIVAL_HOUR, innAddDays, innClockValueAt, innDateValue } from "@/lib/inn-time";
import { CHECK_OUT_HOUR } from "@/features/bookings/pricing";
import { cn } from "@/lib/utils";

// The inn's dates, not the guest's device's: someone booking from Dubai still
// means "the 18th" as the inn counts it. See src/lib/inn-time.ts.
const dateStr = innDateValue;

/** Whole days between two YYYY-MM-DD strings (calendar maths, no clock). */
function nightsBetween(a: string, b: string) {
  const ms = Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`);
  return Number.isNaN(ms) ? 0 : Math.round(ms / 86_400_000);
}
function plusDays(ymd: string, n: number) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const shortFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
function fmt(ymd: string) {
  const d = new Date(`${ymd}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? "—" : shortFmt.format(d);
}

// The portal searches a nightly window; day-use blocks and exact guest counts
// are chosen on the booking page. Check-in defaults to 1pm, checkout to 12noon.
export function SearchBar({ defaults }: { defaults?: { checkIn?: string; checkOut?: string } }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const today = dateStr(new Date());
  const tomorrow = dateStr(innAddDays(new Date(), 1));

  const [inDate, setInDate] = useState(defaults?.checkIn?.slice(0, 10) ?? today);
  const [outDate, setOutDate] = useState(defaults?.checkOut?.slice(0, 10) ?? tomorrow);

  const nights = nightsBetween(inDate, outDate);
  const valid = nights >= 1;

  function changeIn(v: string) {
    if (!v) return;
    setInDate(v);
    // Never let the form hold a check-out on or before check-in.
    if (nightsBetween(v, outDate) < 1) setOutDate(plusDays(v, 1));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid) return;
    const checkIn = innClockValueAt(inDate, INN_ARRIVAL_HOUR);
    const checkOut = innClockValueAt(outDate, CHECK_OUT_HOUR);
    const params = new URLSearchParams({ checkIn, checkOut });
    startTransition(() => router.push(`/?${params.toString()}#rooms`));
  }

  return (
    <form onSubmit={submit} className={cn(card, "p-4 text-slate-900 md:p-6")}>
      <div className="grid grid-cols-2 gap-3">
        <DateField
          label="Check-in"
          sub="from 1:00 PM"
          value={inDate}
          min={today}
          onChange={changeIn}
        />
        <DateField
          label="Check-out"
          sub="by 12:00 noon"
          value={outDate}
          min={plusDays(inDate, 1)}
          onChange={(v) => v && setOutDate(v)}
          invalid={!valid}
        />
      </div>

      <div
        className="mt-3 flex min-h-6 items-center justify-between gap-2 px-1 text-sm"
        aria-live="polite"
      >
        {valid ? (
          <p className="text-slate-500">
            {fmt(inDate)} → {fmt(outDate)}
          </p>
        ) : (
          <p className="font-medium text-red-600">Check-out must be after check-in.</p>
        )}
        <p className="shrink-0 font-semibold text-blue-700">
          {Math.max(nights, 0)} {nights === 1 ? "night" : "nights"}
        </p>
      </div>

      <button type="submit" disabled={!valid || pending} className={cn(ctaButton, "mt-3")}>
        {pending ? <Loader2 className="size-5 animate-spin" /> : null}
        Show available rooms
        {!pending ? <ArrowRight className="size-5" /> : null}
      </button>
    </form>
  );
}

function DateField({
  label,
  sub,
  value,
  min,
  onChange,
  invalid,
}: {
  label: string;
  sub: string;
  value: string;
  min: string;
  onChange: (v: string) => void;
  invalid?: boolean;
}) {
  return (
    <label
      className={cn(
        "relative block cursor-pointer rounded-2xl border bg-white px-4 pt-2 pb-2 focus-within:ring-4",
        invalid
          ? "border-red-400 focus-within:ring-red-500/15"
          : "border-slate-200 focus-within:border-blue-500 focus-within:ring-blue-500/15"
      )}
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
        <CalendarDays className="size-3.5" />
        {label}
      </span>
      <input
        type="date"
        value={value}
        min={min}
        required
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={invalid || undefined}
        className="mt-0.5 w-full cursor-pointer bg-transparent text-[0.95rem] font-semibold text-slate-900 outline-none"
      />
      <span className="block text-[0.7rem] text-slate-400">{sub}</span>
    </label>
  );
}
