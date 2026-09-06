import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { roleMatches, type UserRole } from "@/lib/auth/roles";

// Re-exported so callers keep importing their guards from one place. The
// predicate itself lives in ./roles because client components need it and this
// module reaches for next/headers — see the note there.
export { roleMatches, type UserRole };

export type CurrentUser = {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  isActive: boolean;
  roles: UserRole[];
};

// Per-request cached identity: auth user + profile + role assignments.
//
// getClaims() rather than getUser(): it verifies the access token's signature
// and expiry LOCALLY against the project's published JWKS (WebCrypto), where
// getUser() posts the token to the Auth server and waits for the round trip.
// Measured on this stack: 23.2ms vs 0.24ms per call — and on hosted Supabase
// that round trip is a real internet hop, paid TWICE on every save (once in
// proxy.ts, once here). If a project is still on a symmetric JWT secret,
// getClaims falls back to a getUser-style request, so this is never worse.
//
// It is NOT getSession(): the signature is still checked, so the token cannot
// be forged. What it skips is asking the Auth server whether that user still
// exists. That is not the gate this app relies on — access is
// `booking.profiles.is_active`, read from the database below (and again in
// proxy.ts) on every single request, so a deactivated staff member is still
// locked out on their very next click rather than when their token expires.
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;

  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase
      .from("profiles")
      .select("email, full_name, avatar_url, is_active")
      .eq("id", userId)
      .maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", userId),
  ]);
  if (!profile) return null;

  return {
    id: userId,
    email: profile.email,
    fullName: profile.full_name,
    avatarUrl: profile.avatar_url,
    isActive: profile.is_active,
    roles: (roles ?? []).map((r) => r.role),
  };
});

// For pages/layouts: redirects to login when unauthenticated or deactivated.
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user || !user.isActive) redirect("/login");
  return user;
}

// Admin passes every check.
export function hasRole(user: CurrentUser, role: UserRole): boolean {
  return roleMatches(user.roles, [role]);
}

/**
 * The super admin — one named account, above `admin`.
 *
 * Deliberately NOT a third `booking.user_role`. A role would be assignable
 * from /users, and the only people who could assign it are admins, so an admin
 * could grant it to themselves and the tier would mean nothing. Pinning it to
 * one address makes it the one permission that cannot be handed out from
 * inside the app.
 *
 * It lives in this module rather than lib/auth/roles.ts because roles.ts is
 * imported by client components (the sidebar) and would ship the address in
 * the browser bundle; guards.ts is server-only. Every caller computes the
 * boolean on the server and passes that down.
 *
 * SUPER_ADMIN_EMAIL overrides it without a code change; the default is the
 * owner's account. Compared case-insensitively — Google can return a
 * differently-cased address than the one typed into an invitation.
 */
export const SUPER_ADMIN_EMAIL = (
  process.env.SUPER_ADMIN_EMAIL || "berlcamp@gmail.com"
).toLowerCase();

export function isSuperAdmin(user: CurrentUser | null): boolean {
  return !!user?.email && user.email.toLowerCase() === SUPER_ADMIN_EMAIL;
}

/** For SERVER ACTIONS, like requireRole — throws so the catch reports it. */
export async function requireSuperAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!isSuperAdmin(user)) {
    throw new ForbiddenError("Only the super admin can do this.");
  }
  return user;
}

export class ForbiddenError extends Error {
  constructor(message = "You do not have permission to perform this action.") {
    super(message);
    this.name = "ForbiddenError";
  }
}

/**
 * For SERVER ACTIONS: throws when none of the roles match, so the action's
 * catch turns it into an ActionResult error (see lib/action-result.ts).
 *
 * Do NOT use this in a page. A thrown error in a Server Component renders the
 * error boundary — a bare "something went wrong" screen with a 500 — which
 * tells a front-desk user who wandered onto /reports that the app is broken
 * rather than that the page is not theirs. Pages use `pageRole` below.
 */
export async function requireRole(roles: UserRole[]): Promise<CurrentUser> {
  const user = await requireUser();
  if (!roleMatches(user.roles, roles)) throw new ForbiddenError();
  return user;
}

/**
 * For PAGES: the signed-in user, or `null` when their roles don't allow this
 * page — a UI state, not an exception. Callers render `<AccessDenied />`:
 *
 *     const user = await pageRole(["admin"]);
 *     if (!user) return <AccessDenied requires={["admin"]} />;
 *
 * Still redirects to /login when signed out or deactivated, because that is a
 * different answer ("who are you?") from this one ("not you").
 *
 * Returning null rather than throwing is deliberate: Next sanitises errors in
 * production — the boundary receives a generic message and a digest, so a
 * ForbiddenError is indistinguishable there from a genuine crash, and cannot
 * be rendered as a friendly panel.
 */
export async function pageRole(roles: UserRole[]): Promise<CurrentUser | null> {
  const user = await requireUser();
  return roleMatches(user.roles, roles) ? user : null;
}
