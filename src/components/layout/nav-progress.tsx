"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

type Run = { from: string; progress: number };

/**
 * A thin bar across the top while a page is on its way. It starts when a
 * same-site link is clicked (or Back/Forward is pressed), creeps towards 90%,
 * and completes as soon as the URL actually changes.
 */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const url = search ? `${pathname}?${search}` : pathname;
  const urlRef = useRef(url);
  const [run, setRun] = useState<Run | null>(null);
  const trickle = useRef<ReturnType<typeof setInterval>>(undefined);
  const safety = useRef<ReturnType<typeof setTimeout>>(undefined);

  // The new page is in once the URL differs from where we started.
  const finished = run !== null && run.from !== url;

  useEffect(() => {
    urlRef.current = url;
  }, [url]);

  // After the finish animation, put the bar away.
  useEffect(() => {
    if (!finished) return;
    clearInterval(trickle.current);
    clearTimeout(safety.current);
    const t = setTimeout(() => setRun(null), 400);
    return () => clearTimeout(t);
  }, [finished]);

  useEffect(() => {
    function stop() {
      clearInterval(trickle.current);
      clearTimeout(safety.current);
    }

    function start() {
      stop();
      setRun({ from: urlRef.current, progress: 8 });
      trickle.current = setInterval(
        () =>
          setRun((r) =>
            r && r.progress < 90 ? { ...r, progress: r.progress + (90 - r.progress) * 0.12 } : r
          ),
        200
      );
      // Never leave a bar stuck if a navigation is cancelled.
      safety.current = setTimeout(() => {
        stop();
        setRun(null);
      }, 15000);
    }

    function onClick(e: MouseEvent) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
        return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#") || href.startsWith("mailto:") || href.startsWith("tel:"))
        return;
      const next = new URL(a.href, location.href);
      if (next.origin !== location.origin) return;
      if (next.pathname === location.pathname && next.search === location.search) return;
      start();
    }

    // GET forms that navigate (the trip search and booking filters use next/form).
    // Capture phase: next/form cancels the native submit before bubbling ends.
    function onSubmit(e: SubmitEvent) {
      const form = e.target as HTMLFormElement;
      if (form.method.toLowerCase() !== "get") return;
      if (new URL(form.action, location.href).origin === location.origin) start();
    }

    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    window.addEventListener("popstate", start);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true);
      window.removeEventListener("popstate", start);
      stop();
    };
  }, []);

  const width = finished ? 100 : (run?.progress ?? 0);
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[3px]"
      style={{ opacity: run && !finished ? 1 : 0, transition: "opacity 250ms ease 150ms" }}
    >
      <div
        className="h-full bg-gradient-to-r from-sky-300 via-amber-300 to-orange-400 shadow-[0_0_10px_rgb(251_191_36/0.7)]"
        style={{ width: `${width}%`, transition: run ? "width 200ms ease-out" : "none" }}
      />
    </div>
  );
}
