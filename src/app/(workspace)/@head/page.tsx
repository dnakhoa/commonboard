import { Suspense } from "react";
import { HomeHead } from "../home-head";

// The head slot: what stands on the sky above the window. Only Home has one.
export default function HomeHeadSlot() {
  return (
    <Suspense>
      <HomeHead />
    </Suspense>
  );
}
