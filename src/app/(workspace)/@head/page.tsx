import { Suspense } from "react";
import { HomeHead } from "../home-head";

// The head slot: what stands on the sky above the window. Only Home has one. Other pages have no
// page in this slot, so an unknown address is a plain 404 outside the workspace, and a full load
// of a known one draws default.tsx (nothing). The layout's HeadOnHome clears it after an in-app
// move away from Home.
export default function HomeHeadSlot() {
  return (
    <Suspense>
      <HomeHead />
    </Suspense>
  );
}
