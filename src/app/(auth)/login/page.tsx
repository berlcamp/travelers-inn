import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { GoogleSignInButton } from "@/features/auth/components/google-sign-in-button";
import { Logo } from "@/components/brand/logo";
import { Screen } from "@/components/brand/screen";
import { card, heroPill } from "@/components/brand/styles";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Sign in" };

const ERROR_MESSAGES: Record<string, string> = {
  uninvited: "This Google account has not been invited. Contact the inn administrator.",
  deactivated: "Your account has been deactivated. Contact the inn administrator.",
  auth: "Sign-in failed. Please try again.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; detail?: string }>;
}) {
  const { error, detail } = await searchParams;
  const errorMessage = error ? (ERROR_MESSAGES[error] ?? ERROR_MESSAGES.auth) : null;

  return (
    <Screen
      hero={
        <>
          <div className="flex h-16 items-center gap-3">
            <div className="min-w-0 flex-1">
              <Logo tagline="Staff & front desk" />
            </div>
            <Link href="/" className={cn(heroPill, "px-3 sm:px-4")} aria-label="Back to booking">
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">Back to booking</span>
            </Link>
          </div>
          <div className="mt-6">
            <p className="text-sm font-medium text-blue-100">Booking &amp; Reservations</p>
            <h1 className="mt-1 text-[1.9rem] leading-[1.15] font-bold tracking-tight md:text-4xl">
              Staff sign in
            </h1>
          </div>
        </>
      }
    >
      <div className={cn(card, "space-y-4 p-5 md:p-6")}>
        <div className="flex items-center gap-4">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-white shadow-md ring-1 ring-slate-200">
            <Image src="/logo-mark.png" alt="" width={96} height={96} className="size-8" priority />
          </span>
          <span className="min-w-0">
            <span className="block font-semibold text-slate-900">Bañares Traveler&apos;s Inn</span>
            <span className="block text-sm text-slate-500">Use your invited Google account</span>
          </span>
        </div>

        {errorMessage ? (
          <div
            role="alert"
            className="space-y-1 rounded-2xl bg-red-50 p-3 text-center text-sm text-red-700 ring-1 ring-red-200"
          >
            <p>{errorMessage}</p>
            {detail ? (
              <p className="font-mono text-[0.7rem] leading-snug break-words text-red-600/80">
                {detail}
              </p>
            ) : null}
          </div>
        ) : null}

        <GoogleSignInButton />

        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
          <ShieldCheck className="size-3.5" />
          Staff access is by invitation only.
        </p>
      </div>
    </Screen>
  );
}
