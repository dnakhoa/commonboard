import type { Metadata } from "next";
import { Suspense } from "react";
import { LogoMark } from "@/components/logo-mark";
import { safeNextPath } from "@/lib/auth/next-path";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in · CommonBoard" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-[400px] flex-col gap-6">
        <div className="flex items-center gap-[10px]">
          <LogoMark />
          <span className="text-[15px] font-extrabold tracking-[-0.01em]">CommonBoard</span>
        </div>
        <Suspense>
          <SignInFormFromLink searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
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
