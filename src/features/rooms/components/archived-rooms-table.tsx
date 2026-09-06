"use client";

import type { ColumnDef } from "@tanstack/react-table";
import { DataTable, includesValue } from "@/components/shared/data-table";
import { RoomArchiveButton } from "./room-archive-button";
import type { RoomWithType } from "@/features/rooms/repository";

// The archive is a plain roster: no Guest column and no housekeeping control,
// because an archived room has neither. It cannot be booked (every availability
// read filters it out — migration 20260906000200), so there is nobody in it,
// and nothing to clean.
export function ArchivedRoomsTable({
  rooms,
  isAdmin,
}: {
  rooms: RoomWithType[];
  isAdmin: boolean;
}) {
  const columns: ColumnDef<RoomWithType>[] = [
    { accessorKey: "label", header: "Room" },
    {
      id: "type",
      header: "Type",
      accessorFn: (row) => row.room_type?.name ?? "—",
      filterFn: includesValue,
    },
    {
      accessorKey: "notes",
      header: "Notes",
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">{row.original.notes || "—"}</span>
      ),
    },
  ];

  if (isAdmin) {
    columns.push({
      id: "actions",
      header: () => <span className="sr-only">Actions</span>,
      cell: ({ row }) => (
        <div className="flex justify-end">
          <RoomArchiveButton roomId={row.original.id} label={row.original.label} archived />
        </div>
      ),
    });
  }

  // From the rows on screen, not the full room-type table: an archived-room
  // filter offering a type with nothing archived is an option that can only
  // ever return an empty table. Numeric-aware so "1010" doesn't sort between
  // "101" and "102" the day the inn adds a floor.
  const typeOptions = [...new Set(rooms.map((r) => r.room_type?.name ?? "—"))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((name) => ({ value: name, label: name }));

  return (
    <DataTable
      columns={columns}
      data={rooms}
      searchPlaceholder="Search archived rooms…"
      filterableColumns={
        typeOptions.length > 1 ? [{ id: "type", title: "Type", options: typeOptions }] : []
      }
      emptyMessage="No archived rooms."
    />
  );
}
