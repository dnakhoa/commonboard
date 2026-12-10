import type { Metadata } from "next";
import { Suspense } from "react";
import { safeNextPath } from "@/lib/auth/next-path";
import { SignedInHandOff } from "./signed-in-hand-off";

export const metadata: Metadata = { title: "Signed in · CommonBoard" };

// Where the emailed link lands once it has signed the person in. If the tab they asked from is
// still open, that tab carries on and this one says it can be closed; otherwise this tab goes on.
export default function SignedInPage({ searchParams }: PageProps<"/auth/signed-in">) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <Suspense>
        <HandOffFromLink searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function HandOffFromLink({ searchParams }: { searchParams: PageProps<"/auth/signed-in">["searchParams"] }) {
  const params = await searchParams;
  return <SignedInHandOff next={safeNextPath(typeof params.next === "string" ? params.next : null)} />;
}
