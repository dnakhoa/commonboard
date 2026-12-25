"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";

/** How long the button says Copied. */
const COPIED_MS = 1800;

type Way = { name: string; steps: string[]; label: string; text: (address: string) => string };

const WAYS: Way[] = [
  {
    name: "Claude",
    steps: [
      "In Claude, open Settings, then Connectors.",
      "Add a custom connector and paste this address.",
      "Claude brings you back here to allow it.",
    ],
    label: "Address to paste",
    text: (address) => address,
  },
  {
    name: "Claude Code",
    steps: ["Run this in your terminal.", "In Claude Code, type /mcp and choose commonboard.", "It brings you back here to allow it."],
    label: "Command to run",
    text: (address) => `claude mcp add --scope user --transport http commonboard ${address}`,
  },
];

/** How to connect an agent to this site, for the two ways most people use. */
export function ConnectSteps({ address }: { address: string }) {
  const [wayName, setWayName] = useState(WAYS[0].name);
  const [copied, setCopied] = useState(false);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const way = WAYS.find((each) => each.name === wayName) ?? WAYS[0];
  const text = way.text(address);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      toast.error("Couldn't copy it. Select the text and copy it yourself.");
      return;
    }
    setCopied(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <div className="flex flex-col gap-3 border-t border-line-soft pt-4">
      <span id="connect-h" className="text-[13px] font-medium">
        Connect one
      </span>
      <div role="group" aria-labelledby="connect-h" className="grid grid-cols-2 gap-2">
        {WAYS.map(({ name }) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === way.name}
            onClick={() => {
              setWayName(name);
              setCopied(false);
            }}
            className="h-11 rounded-[10px] border border-line bg-surface text-[14px] font-medium text-ink hover:bg-soft aria-pressed:border-transparent aria-pressed:bg-accent-soft aria-pressed:text-accent-ink"
          >
            {name}
          </button>
        ))}
      </div>
      <ol className="flex list-inside list-decimal flex-col gap-[6px] text-[14px] leading-5 text-ink-soft">
        {way.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="flex gap-2">
        <input
          readOnly
          aria-label={way.label}
          value={text}
          onFocus={(event) => event.currentTarget.select()}
          className="h-11 min-w-0 flex-1 rounded-[10px] border border-field-line bg-panel-field px-3 text-[16px] text-ink md:text-[14px]"
        />
        <button
          type="button"
          onClick={copy}
          className="flex h-11 w-[92px] flex-none items-center justify-center gap-[6px] rounded-[10px] border border-field-line bg-surface text-[14px] font-medium hover:bg-soft"
        >
          {copied ? <PixelIcon name="check" scale={1} className="done-pop" /> : <PixelIcon name="copy" scale={1} />}
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
    </div>
  );
}
