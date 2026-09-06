import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { requireUser, hasRole } from "@/lib/auth/guards";
import { listArchivedRooms } from "@/features/rooms/repository";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { ArchivedRoomsTable } from "@/features/rooms/components/archived-rooms-table";

export const metadata: Metadata = { title: "Archived rooms" };

// Readable by any signed-in staff member, same as /rooms — knowing that room
// 204 was retired rather than mislaid is ordinary front-desk knowledge. Only
// the Restore action is admin, and the table hides it for everyone else.
export default async function ArchivedRoomsPage() {
  const user = await requireUser();
  const isAdmin = hasRole(user, "admin");
  const rooms = await listArchivedRooms();

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Archived rooms"
        description="Retired from the inventory. They can't be booked and don't appear on the calendar or the QR sheet — their past bookings and feedback are kept."
        actions={
          <Button variant="outline" nativeButton={false} render={<Link href="/rooms" />}>
            <ArrowLeft className="size-4" /> Back to rooms
          </Button>
        }
      />
      <ArchivedRoomsTable rooms={rooms} isAdmin={isAdmin} />
    </div>
  );
}
