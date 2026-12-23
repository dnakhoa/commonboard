import type { Metadata } from "next";
import { Suspense } from "react";
import { GatePage } from "@/components/gate-page";
import { safeNextPath } from "@/lib/auth/next-path";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in · CommonBoard" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <GatePage>
      <Suspense>
        <SignInFormFromLink searchParams={searchParams} />
      </Suspense>
    </GatePage>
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
