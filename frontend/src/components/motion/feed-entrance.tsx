"use client";

import { useEffect, useRef, type ReactNode } from "react";

let entered = false;
const visitedFeeds = new Set<string>();

/** Animate only newly entered content; native back/forward keeps its scroll and composition. */
export function FeedEntrance({ children, feedKey }: { children: ReactNode; feedKey: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const initial = !entered && navigation?.type !== "back_forward";
    const changed = entered && !visitedFeeds.has(feedKey);
    entered = true;
    visitedFeeds.add(feedKey);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const targets = initial ? Array.from(root.querySelectorAll(".image-card")).slice(0, 3) : changed ? [root] : [];
    const animations = targets.map((target, index) => target.animate?.([
      { opacity: 0, transform: "translateY(8px)" },
      { opacity: 1, transform: "translateY(0)" },
    ], { duration: initial ? 280 : 200, delay: initial ? index * 50 : 0, fill: "backwards", easing: "cubic-bezier(.22,1,.36,1)" }));
    return () => animations.forEach((animation) => animation?.cancel());
  }, [feedKey]);
  return <div ref={ref} className="feed-entrance">{children}</div>;
}
