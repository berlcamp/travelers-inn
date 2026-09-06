"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Archive, ArchiveRestore } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { archiveRoom, restoreRoom } from "@/features/rooms/actions";

// Admin-only, like the rest of the actions column.
//
// Both directions confirm, because both move the room between two lists the
// user is not currently looking at — archiving takes it off this page, and
// restoring takes it off the archive. Neither is destructive, so the copy says
// what changes rather than warning.
//
// Archiving can be refused server-side (a room with a stay still to come), and
// that refusal names the bookings — it surfaces as an ordinary error toast,
// because whether a room has live bookings is not known at render time.
export function RoomArchiveButton({
  roomId,
  label,
  archived,
}: {
  roomId: string;
  label: string;
  archived: boolean;
}) {
  const router = useRouter();

  return (
    <ConfirmDialog
      trigger={
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={archived ? `Restore room ${label}` : `Archive room ${label}`}
        >
          {archived ? <ArchiveRestore /> : <Archive />}
        </Button>
      }
      title={archived ? `Restore room ${label}?` : `Archive room ${label}?`}
      description={
        archived
          ? "It goes back on the rooms list and can be booked again straight away."
          : "It leaves the rooms list, the calendar and the QR sheet, and stops being bookable. " +
            "Its past bookings, payments and feedback are kept, and you can restore it at any time. " +
            "For a room that is only temporarily unusable, set it Out of service instead."
      }
      confirmLabel={archived ? "Restore room" : "Archive room"}
      onConfirm={async () => {
        const result = archived ? await restoreRoom(roomId) : await archiveRoom(roomId);
        if (result.ok) {
          toast.success(archived ? `Room ${label} restored.` : `Room ${label} archived.`);
          router.refresh();
        } else {
          toast.error(result.error);
        }
      }}
    />
  );
}
