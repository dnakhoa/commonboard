import { Suspense } from "react";
import { HomeHead } from "../home-head";
import { OnlyOnHome } from "./only-on-home";

// The head slot: what stands on the sky above the window. Only Home has one. Other pages have no
// page in this slot, so an unknown address is a plain 404 outside the workspace, and a full load
// of a known one draws default.tsx (nothing).
export default function HomeHeadSlot() {
  return (
    <OnlyOnHome>
      <Suspense>
        <HomeHead />
      </Suspense>
    </OnlyOnHome>
  );
}
