"use client";

import { startTransition, useOptimistic, useRef, useState } from "react";
import { toast } from "sonner";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { answered } from "@/lib/answered";
import { disconnectAgentAction } from "./actions";

const BUTTON =
  "flex h-11 flex-none items-center justify-center rounded-[10px] border border-field-line bg-surface px-4 text-[14px] font-medium hover:bg-soft";

/** The connected agents. Disconnect asks once, in place. */
export function AgentList({ agents }: { agents: { id: string; name: string; since: string }[] }) {
  const [shown, hide] = useOptimistic(agents, (current, id: string) => current.filter((agent) => agent.id !== id));
  const [askingId, setAskingId] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);

  function disconnect({ id, name }: { id: string; name: string }) {
    setAskingId(null);
    list.current?.focus();
    startTransition(async () => {
      hide(id);
      const { reason } = await answered(disconnectAgentAction(id));
      if (reason) toast.error(reason);
      else toast(`${name} is disconnected`);
    });
  }

  return (
    <div ref={list} tabIndex={-1} role="group" aria-label="Connected agents" className="rounded-xl">
      {shown.length === 0 ? (
        <p className="arrive-soft m-0 flex items-center gap-3 rounded-xl bg-column px-3 py-2 text-[14px] leading-5 text-ink-muted">
          <PixelIcon name="crane" scale={2} />
          No agent is connected.
        </p>
      ) : (
        <ul className="flex flex-col">
          {shown.map((agent) => (
            <li key={agent.id} className="border-t border-line-soft py-[10px] last:pb-0">
              {askingId === agent.id ? (
                <div className="arrive-soft flex flex-col gap-3 rounded-xl bg-panel-field p-3">
                  <p className="m-0 text-[14px] leading-5">
                    <strong className="font-semibold break-words">Disconnect {agent.name}?</strong> It can&rsquo;t work your boards
                    any more. Your cards stay as they are.
                  </p>
                  <div className="flex gap-2">
                    <button type="button" autoFocus onClick={() => disconnect(agent)} className={`${BUTTON} text-danger`}>
                      Disconnect
                    </button>
                    <button type="button" onClick={() => setAskingId(null)} className={BUTTON}>
                      Keep it
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-11 items-center gap-3">
                  <PixelIcon name="crane" scale={2} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[14px] font-medium">{agent.name}</span>
                    <span className="text-[13px] text-ink-muted">{agent.since}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Disconnect ${agent.name}`}
                    onClick={() => setAskingId(agent.id)}
                    className={BUTTON}
                  >
                    Disconnect
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
