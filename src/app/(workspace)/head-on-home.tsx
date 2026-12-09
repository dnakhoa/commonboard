"use client";

import { usePathname } from "next/navigation";

// The head slot keeps what it last showed when someone moves on from Home in the app (that is
// how a parallel route's default works), so it is shown only while Home is the page. Clearing it
// this way, rather than with a catch-all page in the slot, leaves addresses outside the workspace
// (sign-in, the landing page) to their own routes.
export function HeadOnHome({ children }: { children: React.ReactNode }) {
  return usePathname() === "/" ? children : null;
}
