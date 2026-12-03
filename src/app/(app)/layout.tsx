import { requireUser } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { innFormatter } from "@/lib/inn-time";
import { Logo } from "@/components/brand/logo";
import { StaffPills, StaffTabBar } from "@/components/layout/staff-nav";
import { UserMenu } from "@/components/layout/user-menu";

const todayFmt = innFormatter({ weekday: "long", month: "long", day: "numeric" });

/**
 * The staff shell wears the car-rental look: a blue hero carrying the brand,
 * the account pill and (on a laptop) every destination as a pill; the page
 * itself on a pale rounded sheet. On a phone the nav moves to a bottom tab bar.
 */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const roleLabel =
    user.roles.length > 0
      ? user.roles.map((r) => ROLE_LABELS[r] ?? r).join(" · ")
      : "No role assigned";
  const firstName = user.fullName.split(" ")[0] || "there";

  return (
    <div className="screen-page min-h-svh">
      <div className="mx-auto flex min-h-svh w-full flex-col md:min-h-0 md:max-w-[90rem] md:px-6 md:pt-4 md:pb-12 lg:px-8 print:block print:max-w-none print:p-0">
        <header className="brand-gradient screen-hero px-4 pt-[max(env(safe-area-inset-top),0.5rem)] pb-12 text-white sm:px-5 md:px-1 md:pb-6 print:hidden">
          <div className="flex h-16 items-center gap-3">
            <div className="min-w-0 flex-1">
              <Logo href="/dashboard" tagline="Front desk" />
            </div>
            <span className="hidden h-8 items-center rounded-full bg-white/10 px-3 text-xs font-semibold text-blue-50 ring-1 ring-white/20 lg:inline-flex">
              {roleLabel}
            </span>
            <UserMenu
              user={{
                fullName: user.fullName,
                email: user.email,
                avatarUrl: user.avatarUrl,
                roleLabel,
              }}
            />
          </div>

          <div className="mt-2 md:hidden">
            <p className="text-sm text-blue-100">{todayFmt.format(new Date())}</p>
            <p className="text-[1.6rem] leading-tight font-bold tracking-tight">Hi, {firstName}</p>
          </div>

          <div className="mt-2">
            <StaffPills roles={user.roles} />
          </div>
        </header>

        {/* No padding on paper: the @page margin already provides the real
            one, and doubling it costs rows on a sheet meant to hold a whole
            shift. */}
        <main className="sheet relative -mt-7 min-w-0 flex-1 rounded-t-[1.75rem] px-3 pt-5 pb-28 sm:px-4 md:mt-0 md:flex-none md:rounded-[2rem] md:p-6 md:pb-8 md:shadow-2xl md:shadow-blue-950/30 lg:p-8 print:m-0 print:rounded-none print:p-0 print:shadow-none">
          <div className="rise-in">{children}</div>
        </main>
      </div>
      <StaffTabBar roles={user.roles} />
    </div>
  );
}
