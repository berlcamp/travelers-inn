import Link from "next/link";
import { ChevronDown, User } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { SignOutButton } from "@/components/layout/sign-out-button";

export type MenuUser = {
  fullName: string;
  email: string;
  avatarUrl: string | null;
  roleLabel: string;
};

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/** The account menu, worn as a frosted pill on the blue hero. */
export function UserMenu({ user }: { user: MenuUser }) {
  const shortName = user.fullName.length > 22 ? `${user.fullName.slice(0, 20)}…` : user.fullName;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <button
            aria-label="Account menu"
            className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white/12 p-1 text-sm font-medium text-white ring-1 ring-white/20 transition-colors outline-none hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white active:bg-white/25 md:pr-3"
          >
            <Avatar className="size-9">
              {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
              <AvatarFallback className="bg-white text-xs font-bold text-blue-800">
                {initials(user.fullName)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden md:block">{shortName}</span>
            <ChevronDown className="hidden size-4 text-blue-100 md:block" />
          </button>
        }
      />
      <DropdownMenuContent align="end" className="min-w-[250px]">
        {/* The group wrapper is load-bearing, not decoration: Base UI's
            Menu.GroupLabel reads MenuGroupContext and THROWS without a
            Menu.Group around it, which takes the whole menu down on open
            rather than degrading. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <div className="flex items-center gap-3 py-1">
              <Avatar className="size-10 shrink-0">
                {user.avatarUrl ? <AvatarImage src={user.avatarUrl} alt="" /> : null}
                <AvatarFallback className="cta-gradient text-xs font-bold text-white">
                  {initials(user.fullName)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 space-y-1">
                <p className="truncate text-sm leading-none font-semibold text-slate-900">
                  {user.fullName}
                </p>
                <p className="truncate text-xs leading-none font-normal text-slate-500">
                  {user.email}
                </p>
                <p className="inline-flex rounded-full bg-blue-50 px-2 py-0.5 text-[0.7rem] font-semibold text-blue-700">
                  {user.roleLabel}
                </p>
              </div>
            </div>
          </DropdownMenuLabel>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuItem render={<Link href="/profile" />}>
          <User className="size-4" />
          Edit profile
        </DropdownMenuItem>

        <DropdownMenuSeparator />

        <SignOutButton />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
