import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { GatePage } from "@/components/gate-page";
import { personFromClaims } from "@/lib/people/person";
import { createRequestDb } from "@/lib/supabase/server";
import { readAskingApp } from "@/server/agents";
import { BackToApp, RequestGone } from "./answered-app";
import { ConsentForm } from "./consent-form";

export const metadata: Metadata = { title: "Connect an agent · CommonBoard", referrer: "no-referrer" };

/**
 * Where an agent such as Claude sends someone to be let in (Supabase's authorization_url_path). It
 * says who asks, what they could do and couldn't, and nothing happens without Allow. Signed out,
 * the proxy asks for a sign-in first and comes back here.
 */
export default function ConsentPage({ searchParams }: PageProps<"/oauth/consent">) {
  return (
    <GatePage>
      <Suspense fallback={<div role="status" aria-label="Loading" className="h-[420px]" />}>
        <AskingApp searchParams={searchParams} />
      </Suspense>
    </GatePage>
  );
}

async function AskingApp({ searchParams }: { searchParams: PageProps<"/oauth/consent">["searchParams"] }) {
  const { authorization_id: id } = await searchParams;
  const db = await createRequestDb();
  const { data } = await db.auth.getClaims();
  if (!data?.claims.email) redirect("/sign-in");
  const asking = await readAskingApp(db, typeof id === "string" ? id : "");
  switch (asking.state) {
    case "gone":
      return <RequestGone />;
    case "allowed":
      return <BackToApp goTo={asking.goTo} allowed name="Your agent" />;
    case "asking": {
      const { name, email } = personFromClaims(data.claims);
      return <ConsentForm app={asking.app} person={{ id: data.claims.sub, name, email }} />;
    }
  }
}
