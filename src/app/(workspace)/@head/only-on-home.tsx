"use client";

import { usePathname } from "next/navigation";

/**
 * Shows Home's head only while Home is the page. Moving on from Home in the app keeps the head
 * slot's last page (that is how parallel routes behave on a soft navigation), so without this the
 * greeting would stay on the sky above other pages. A full load of any other address draws the
 * slot's default, which is empty.
 */
export function OnlyOnHome({ children }: { children: React.ReactNode }) {
  return usePathname() === "/" ? children : null;
}
