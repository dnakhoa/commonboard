import type { Metadata } from "next";
import Link from "next/link";
import { GatePage } from "@/components/gate-page";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";

export const metadata: Metadata = { title: "Nothing here · CommonBoard" };

/** How far each stone of the path sits below the top one, in pixels, and how clear it still is. */
const STONES = [
  { drop: 6, opacity: 1 },
  { drop: 0, opacity: 1 },
  { drop: 9, opacity: 0.55 },
  { drop: 3, opacity: 0.25 },
];

// An address with no page: a path of stepping stones that stops, with a crane on the last sure one.
export default function NotFound() {
  return (
    <GatePage>
      <div className="flex flex-col items-center gap-5 text-center">
        <div aria-hidden="true" className="flex h-[66px] items-end gap-3">
          {STONES.map(({ drop, opacity }, i) => (
            <span key={i} className="zr-in relative" style={{ animationDelay: `${0.15 + i * 0.12}s` }}>
              <span className="block" style={{ opacity, translate: `0 ${drop - 9}px` }}>
                {i === 1 && <PixelIcon name="crane" scale={3} className="absolute bottom-[7px] left-1/2 max-w-none -translate-x-1/2" />}
                <PixelIcon name="stepping-stone" scale={4} />
              </span>
            </span>
          ))}
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em]">There&rsquo;s nothing here</h1>
          <p className="text-[15px] leading-[22px] text-ink-muted">
            The link may be old, or part of it may be missing.
          </p>
        </div>
        <Link
          href="/"
          className="flex h-12 w-full items-center justify-center rounded-[14px] bg-accent text-[15px] font-semibold text-on-accent hover:bg-accent-hover"
        >
          Go to Home
        </Link>
      </div>
    </GatePage>
  );
}
