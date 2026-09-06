import type { Metadata } from "next";
import Link from "next/link";
import { Archive, Plus, QrCode, Tags } from "lucide-react";
import { requireUser, hasRole, isSuperAdmin } from "@/lib/auth/guards";
import { listRoomsWithOccupancy, listRoomTypes } from "@/features/rooms/repository";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { RoomsTable } from "@/features/rooms/components/rooms-table";
import { RoomFormDialog } from "@/features/rooms/components/room-form-dialog";

export const metadata: Metadata = { title: "Rooms" };

export default async function RoomsPage() {
  const user = await requireUser();
  const isAdmin = hasRole(user, "admin");
  // Adding a room is restricted to the one named account — see guards.ts. The
  // server action enforces it too; this only decides whether to draw the
  // control.
  const canAddRoom = isSuperAdmin(user);
  const [rooms, roomTypes] = await Promise.all([listRoomsWithOccupancy(), listRoomTypes()]);
  const activeTypes = roomTypes.filter((t) => t.is_active);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Rooms"
        description="Physical rooms and their housekeeping status."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" nativeButton={false} render={<Link href="/rooms/qr" />}>
              <QrCode className="size-4" /> QR codes
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link href="/rooms/archived" />}>
              <Archive className="size-4" /> Archived
            </Button>
            {canAddRoom && activeTypes.length > 0 ? (
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground border-border rounded-full border px-2 py-0.5 text-[11px] font-medium tracking-wide uppercase">
                  Super admin only
                </span>
                <RoomFormDialog
                  roomTypes={activeTypes}
                  trigger={
                    <Button>
                      <Plus className="size-4" /> Add room
                    </Button>
                  }
                />
              </div>
            ) : null}
          </div>
        }
      />

      {roomTypes.length === 0 ? (
        <EmptyState
          icon={Tags}
          title="No room types yet"
          description="Create a room type first — rooms belong to a type that carries the pricing."
          action={
            isAdmin ? (
              <Button render={<Link href="/room-types" />} nativeButton={false} variant="outline">
                Go to Room Types
              </Button>
            ) : null
          }
        />
      ) : (
        <RoomsTable rooms={rooms} roomTypes={activeTypes} isAdmin={isAdmin} />
      )}
    </div>
  );
}
