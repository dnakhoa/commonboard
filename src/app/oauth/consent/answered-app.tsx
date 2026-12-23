"use client";

import Link from "next/link";
import { type ReactNode, useEffect } from "react";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import "./consent.css";

/** Long enough to read the line and see the crane go, short enough not to wait for. */
const GO_MS = 1600;

const BUTTON =
  "flex h-[46px] items-center justify-center rounded-[10px] px-4 text-[15px] font-medium transition-transform duration-[120ms] ease-out active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100";
const MAIN_BUTTON = `${BUTTON} bg-accent text-on-accent hover:bg-accent-hover`;
const OTHER_BUTTON = `${BUTTON} border border-field-line bg-surface hover:bg-soft`;

/** The crane by the gate: it waits, flies in through the gate, or goes back out. */
export function GateCrane({ fly }: { fly: "wait" | "in" | "out" }) {
  return (
    <div aria-hidden="true" className="cr-crane" data-fly={fly}>
      <span className="cr-turn">
        <span className="cr-up">
          <PixelIcon name="crane" scale={3} />
        </span>
        <span className="cr-low">
          <PixelIcon name="crane-low" scale={3} />
        </span>
      </span>
    </div>
  );
}

/** Once answered: says what happened and takes the person back to the app, which is told either way. */
export function BackToApp({ goTo, allowed, name, place = "your agent" }: { goTo: string; allowed: boolean; name: string; place?: string }) {
  useEffect(() => {
    const timer = window.setTimeout(() => window.location.assign(goTo), GO_MS);
    return () => window.clearTimeout(timer);
  }, [goTo]);
  return (
    <>
      <GateCrane fly={allowed ? "in" : "out"} />
      <Said title={allowed ? `${name} is connected` : "Nothing was connected"}>
        {allowed ? "" : `${name} can’t see or change anything here. `}Taking you back to {place} now.
      </Said>
      <a href={goTo} className={`${allowed ? MAIN_BUTTON : OTHER_BUTTON} mt-5`}>
        Go to {place}
      </a>
    </>
  );
}

/** The request ran out, was used already, or never was. */
export function RequestGone() {
  return (
    <>
      <GateCrane fly="wait" />
      <Said title="This request has run out">
        It was open too long, or was already used. Ask your agent to connect again and it will bring you back here.
      </Said>
      <Link href="/" className={`${OTHER_BUTTON} mt-5`}>
        Go to your Home
      </Link>
    </>
  );
}

function Said({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="status" className="arrive-soft flex flex-col gap-[6px]">
      <h1 className="text-[28px] leading-[34px] font-semibold tracking-[-0.02em] break-words">{title}</h1>
      <p className="text-[15px] leading-[22px] text-ink-muted">{children}</p>
    </div>
  );
}
