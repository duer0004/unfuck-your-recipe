"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * Takes focus when a result arrives, so keyboard and screen reader users land
 * on it, and so the page scrolls to the recipe.
 */
export function ResultHeading({ children }: { children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <h2 ref={heading} tabIndex={-1}>
      {children}
    </h2>
  );
}
