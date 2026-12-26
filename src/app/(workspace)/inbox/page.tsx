import type { Metadata } from "next";
import { createRequestDb } from "@/lib/supabase/server";
import { listInboxCards } from "@/server/inbox";
import { listAddTargets } from "@/server/work";
import { ensureMyWorkspace } from "@/server/workspaces";
import { InboxList } from "./inbox-list";

export const metadata: Metadata = { title: "Inbox · CommonBoard" };

export default async function InboxPage() {
  const db = await createRequestDb();
  await ensureMyWorkspace(db);
  const [cards, targets] = await Promise.all([listInboxCards(db), listAddTargets(db)]);

  return (
    <div className="flex w-full max-w-[880px] flex-col gap-6 px-4 pt-5 pb-10 md:px-12 md:pt-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-[24px] leading-[30px] font-semibold tracking-[-0.02em] md:text-[28px] md:leading-[34px]">
          Inbox
        </h1>
        <p className="m-0 text-[15px] leading-6 text-ink-muted">
          Capture now, choose a board when you’re ready. Nothing here is on a board yet.
        </p>
      </div>
      <InboxList cards={cards} targets={targets} />
    </div>
  );
}
