"use client";

import { useLayoutEffect, useRef, useState } from "react";

// Use the business's time zone so the server and browser switch years together.
function currentYear(): string {
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    timeZone: "America/Chicago",
  }).format(new Date());
}

export function CopyrightYear() {
  const ref = useRef<HTMLSpanElement>(null);
  // Keep React's initial text stable; synchronize the DOM after hydration,
  // including when cached HTML was generated in an earlier year.
  const [initialYear] = useState(currentYear);

  useLayoutEffect(() => {
    const update = () => {
      const year = currentYear();
      if (ref.current && ref.current.textContent !== year) {
        ref.current.textContent = year;
      }
    };
    update();
    // Refresh pages left open across New Year's.
    const timer = window.setInterval(update, 60_000);
    window.addEventListener("focus", update);
    window.addEventListener("pageshow", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      window.removeEventListener("pageshow", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, []);

  return <span ref={ref} suppressHydrationWarning>{initialYear}</span>;
}
