import type { Metadata } from "next";
import { Suspense } from "react";
import { LogoMark } from "@/components/logo-mark";
import { PixelSprite } from "@/components/pixel-art/pixel-sprite";
import { torii } from "@/components/pixel-art/sprites";
import { SkyBackdrop } from "@/components/sky-shell";
import { safeNextPath } from "@/lib/auth/next-path";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in · CommonBoard" };

// Sign-in at the gate: the form on a frosted card under the morning sky (the night sky in the
// dark theme), with a torii standing on the card's top edge. There is no workspace yet, so no
// clock to follow: the sky is the morning's.
export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <div data-sky="morning" className="relative isolate min-h-screen">
      <SkyBackdrop />
      <main className="relative flex min-h-screen items-center justify-center px-4 py-12">
        <div className="flex w-full max-w-[440px] flex-col items-center gap-6">
          <div className="zen-rise mb-[72px] flex items-center gap-[10px] self-start">
            <LogoMark />
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-on-sky">CommonBoard</span>
          </div>
          <div className="relative w-full">
            <div aria-hidden="true" className="zen-gate pointer-events-none absolute top-[-84px] left-1/2 z-[1] -ml-12 size-24">
              <PixelSprite sprite={torii} className="block size-full" />
            </div>
            <div
              style={{ animationDelay: "0.1s" }}
              className="glass-window zen-rise relative w-full rounded-window border px-5 pt-10 pb-7 md:px-7 md:pt-11 md:pb-8"
            >
              <Suspense>
                <SignInFormFromLink searchParams={searchParams} />
              </Suspense>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

async function SignInFormFromLink({
  searchParams,
}: {
  searchParams: PageProps<"/sign-in">["searchParams"];
}) {
  const params = await searchParams;
  const next = safeNextPath(typeof params.next === "string" ? params.next : null);
  return <SignInForm next={next} linkFailed={params.error === "link"} />;
}
