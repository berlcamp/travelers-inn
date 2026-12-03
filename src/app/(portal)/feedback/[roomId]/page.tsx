import type { Metadata } from "next";
import { getRoomPublic } from "@/features/feedback/repository";
import { FeedbackForm } from "@/features/feedback/components/feedback-form";
import { DoorClosed } from "lucide-react";
import { Screen } from "@/components/brand/screen";
import { card } from "@/components/brand/styles";
import { PortalTopRow } from "@/features/portal/components/portal-chrome";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Share your feedback" };

export default async function FeedbackPage({ params }: { params: Promise<{ roomId: string }> }) {
  const { roomId } = await params;
  const room = await getRoomPublic(roomId);

  // A neutral message either way — never reveal whether an id exists.
  if (!room) {
    return (
      <Screen hero={<PortalTopRow />}>
        <div className="flex flex-col items-center gap-3 rounded-3xl bg-white px-6 py-10 text-center ring-1 ring-slate-900/5">
          <div className="grid size-14 place-items-center rounded-2xl bg-blue-50 text-blue-600">
            <DoorClosed className="size-7" />
          </div>
          <h1 className="text-base font-semibold text-slate-900">
            We couldn&apos;t find that room
          </h1>
          <p className="max-w-xs text-[0.95rem] text-slate-600">
            Please check the code on your room tag, or ask our front desk for help.
          </p>
        </div>
      </Screen>
    );
  }

  return (
    <Screen
      hero={
        <>
          <PortalTopRow />
          <div className="mt-6">
            <p className="text-sm font-medium text-blue-100">
              Room {room.label}
              {room.typeName ? ` · ${room.typeName}` : ""}
            </p>
            <h1 className="mt-1 text-[1.9rem] leading-[1.15] font-bold tracking-tight md:text-4xl">
              How did we do?
            </h1>
            <p className="mt-2 max-w-md text-[0.95rem] text-blue-100/90">
              It takes fifteen seconds and helps us look after the next guest.
            </p>
          </div>
        </>
      }
    >
      <div className={cn(card, "p-4 md:p-6")}>
        <FeedbackForm roomId={room.id} />
      </div>
    </Screen>
  );
}
