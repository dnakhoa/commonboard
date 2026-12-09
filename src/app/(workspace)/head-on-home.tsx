"use client";

import { usePathname } from "next/navigation";

/**
 * Shows the `head` slot only on Home. A slot keeps its last page when someone moves on in the
 * app, so Home's head would stay on the sky above every other page; this drops it once the
 * address is no longer Home. (A catch-all page in the slot cleared it before, but a catch-all
 * under a route group at the root matches every address and shadowed Sign in, so `next dev`
 * served it as a 404.)
 */
export function HeadOnHome({ children }: { children: React.ReactNode }) {
  return usePathname() === "/" ? children : null;
}
