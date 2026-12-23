import type { ReactNode } from "react";
import { LogoMark } from "@/components/logo-mark";
import { PixelSprite } from "@/components/pixel-art/pixel-sprite";
import { torii } from "@/components/pixel-art/sprites";
import { SkyBackdrop } from "@/components/sky-shell";

/**
 * The page at the gate, where someone arrives from outside: a frosted card under the morning sky
 * (the night sky in the dark theme), with a torii standing on the card's top edge. There may be no
 * workspace yet, so no clock to follow: the sky is the morning's.
 */
export function GatePage({ children }: { children: ReactNode }) {
  return (
    <div data-sky="morning" className="relative isolate min-h-screen overflow-x-clip">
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
              {children}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
