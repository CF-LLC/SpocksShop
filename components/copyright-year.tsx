"use client";

import { useSyncExternalStore } from "react";

// Use the business's time zone so the server and browser switch years together.
function currentYear(): string {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    timeZone: "America/Chicago",
  }).format(new Date());
}

function subscribe(onChange: () => void) {
  // Refresh cached pages and pages left open across New Year's.
  const timer = window.setInterval(onChange, 60_000);
  window.addEventListener("focus", onChange);
  window.addEventListener("pageshow", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.clearInterval(timer);
    window.removeEventListener("focus", onChange);
    window.removeEventListener("pageshow", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

export function CopyrightYear() {
  const year = useSyncExternalStore(subscribe, currentYear, currentYear);
  return <span suppressHydrationWarning>{year}</span>;
}
