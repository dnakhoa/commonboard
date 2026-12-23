import { todayIn } from "@/lib/calendar/calendar";
import { requestOrigin } from "@/lib/auth/request-origin";
import { MCP_PATH } from "@/mcp/site";
import type { Db } from "@/lib/supabase/db";
import { type Agent, listAgents } from "@/server/agents";
import { AgentList } from "./agent-list";
import { ConnectSteps } from "./connect-steps";

/**
 * The AI agents that may work as the person: each with the day it was allowed and a way to
 * disconnect it, then the steps to connect one. Nothing here says how much an agent has done. A
 * site where agents can't sign in shows nothing at all.
 */
export async function Agents({ db, timeZone }: { db: Db; timeZone: string }) {
  let agents: Agent[] | null;
  try {
    agents = await listAgents(db);
  } catch (error) {
    console.error("Reading the connected agents failed", error);
    return (
      <Section>
        <p role="alert" className="m-0 text-[14px] leading-5 text-ink-muted">
          Couldn&rsquo;t read which agents are connected. Reload the page to try again.
        </p>
      </Section>
    );
  }
  if (!agents) return null;
  const address = `${await requestOrigin()}${MCP_PATH}`;
  return (
    <Section>
      <AgentList agents={agents.map(({ id, name, allowedAt }) => ({ id, name, since: since(allowedAt, timeZone) }))} />
      <ConnectSteps address={address} />
    </Section>
  );
}

function Section({ children }: { children: React.ReactNode }) {
  return (
    <section aria-labelledby="agents-h" className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-col gap-1">
        <h2 id="agents-h" className="m-0 text-[15px] font-semibold">
          Agents
        </h2>
        <p className="text-[13px] leading-[18px] text-ink-muted">An AI agent, such as Claude, can work your boards as you.</p>
      </div>
      {children}
    </section>
  );
}

/** "Since 12 December", with the year when it wasn't this one. */
function since(at: string, timeZone: string): string {
  const now = todayIn(new Date(), timeZone);
  const day = todayIn(new Date(at), timeZone);
  const said = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    ...(day.slice(0, 4) === now.slice(0, 4) ? {} : { year: "numeric" }),
  }).format(new Date(`${day}T00:00:00Z`));
  return day === now ? "Since today" : `Since ${said}`;
}
