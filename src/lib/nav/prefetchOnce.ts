const prefetchedRoutes = new Set<string>();

/**
 * Prefetches a Next.js App Router destination at most once per browser session
 * so repeated state/scroll renders never re-trigger redundant router work.
 */
export function prefetchRouteOnce(
  router: { prefetch: (href: string) => void },
  href: string
): void {
  if (!href || prefetchedRoutes.has(href)) return;
  prefetchedRoutes.add(href);
  try {
    router.prefetch(href);
  } catch {
    // Ignore transient router prefetch errors cleanly
  }
}
