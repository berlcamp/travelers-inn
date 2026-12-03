import {
  Banknote,
  CalendarDays,
  ClipboardList,
  DoorOpen,
  LayoutGrid,
  MessageSquareHeart,
  Search,
  Settings,
  Tags,
  Users,
} from "lucide-react";
import { roleMatches, type UserRole } from "@/lib/auth/roles";

export type NavItem = {
  title: string;
  /** Shorter label for the phone's bottom tab bar. */
  short?: string;
  href: string;
  icon: React.ElementType;
  /**
   * The roles whose holders may open this page — the SAME list the page passes
   * to `pageRole`. Omitted means any signed-in staff member, matching a page
   * guarded by `requireUser` alone. Keep the two in step: an item drawn for
   * someone the page will refuse is the bug this field exists to prevent.
   */
  requires?: UserRole[];
};

// The front desk's day, in the order it happens: check what's free, see the
// week, work the reservations, then the rooms themselves and what guests said.
export const FRONT_DESK: NavItem[] = [
  { title: "Dashboard", short: "Home", href: "/dashboard", icon: LayoutGrid },
  {
    title: "Availability",
    short: "Search",
    href: "/availability",
    icon: Search,
    requires: ["admin", "front_desk"],
  },
  { title: "Calendar", href: "/calendar", icon: CalendarDays, requires: ["admin", "front_desk"] },
  { title: "Bookings", href: "/bookings", icon: ClipboardList, requires: ["admin", "front_desk"] },
  { title: "Rooms", href: "/rooms", icon: DoorOpen },
  { title: "Feedback", href: "/feedbacks", icon: MessageSquareHeart },
  // Front desk's own remittance sheet; admins see everyone's from the same
  // page. It sits with the daily work rather than under Reports because it's
  // something a receptionist prints at the end of a shift, not analysis.
  {
    title: "Collections",
    href: "/collections",
    icon: Banknote,
    requires: ["admin", "front_desk"],
  },
];

// Admin-only: what the inn *is* and who runs it, rather than what it's doing
// today. Filtered out entirely for front desk — a link that refuses to open
// reads as a fault rather than as a boundary.
export const ADMIN: NavItem[] = [
  // Reports is deliberately UNLISTED, not deleted: /reports still exists and
  // still guards itself with pageRole(["admin"]), so a bookmark keeps working.
  // Dropping the menu item only stops it being offered. Re-add it here — the
  // page needs no other change.
  { title: "Room Types", href: "/room-types", icon: Tags, requires: ["admin"] },
  { title: "Staff", href: "/users", icon: Users, requires: ["admin"] },
  { title: "Settings", href: "/settings", icon: Settings, requires: ["admin"] },
];

/** One predicate for the whole menu, shared with the page guards. */
export function visibleFor(roles: UserRole[], items: NavItem[]) {
  return items.filter((item) => !item.requires || roleMatches(roles, item.requires));
}

export function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}
