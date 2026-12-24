import { Suspense } from "react";
import { FocusProvider } from "@/components/focus/focus-provider";
import { OfflineNotice } from "@/components/offline-notice";
import { PageAnnouncer } from "@/components/page-announcer";
import { MAIN_ID, SkipLink } from "@/components/skip-link";
import { SkyShell } from "@/components/sky-shell";
import { lightFor } from "@/lib/theme/sky";
import { HeadOnHome } from "./head-on-home";
import { KeepFresh } from "./keep-fresh";
import { Sidebar, SidebarPlaceholder } from "./sidebar";
import { ShellLoading } from "./shell-loading";
import { readSignedIn } from "./signed-in";

// The app shell (the v2 look): a sky that follows the time of day behind everything, the
// sidebar standing on the sky, and the page in a frosted window beside it. On a phone the window
// runs edge to edge under a band of sky that holds the top bar, with the tab bar below. A page
// may put a head on the sky above its window through the `head` slot (Home's greeting does).
// The focus timer runs across every page, so it lives here.
export default function WorkspaceLayout({ children, head }: LayoutProps<"/">) {
  return (
    <FocusProvider>
      <OfflineNotice />
      <KeepFresh />
      {/* The sky depends on the workspace's clock, so the shell waits for it rather than paint
          a sky that might be wrong. Meanwhile its outline shows, with no sky. */}
      <Suspense fallback={<ShellLoading />}>
        <WorkspaceShell head={head}>{children}</WorkspaceShell>
      </Suspense>
    </FocusProvider>
  );
}

async function WorkspaceShell({ head, children }: { head: React.ReactNode; children: React.ReactNode }) {
  const { workspace } = await readSignedIn();
  // Read after the request's own data, so the sky is chosen for this visit, not prerendered.
  const light = lightFor(new Date(), workspace.timeZone);

  return (
    <SkyShell light={light} timeZone={workspace.timeZone} className="group/shell relative flex min-h-screen flex-col md:flex-row">
      <SkipLink />
      {/* The navigation reads the person's boards, so it streams in behind its own boundary. */}
      <Suspense fallback={<SidebarPlaceholder />}>
        <Sidebar />
      </Suspense>
      <main id={MAIN_ID} className="flex min-w-0 flex-1 flex-col outline-none md:py-[14px] md:pr-[14px]">
        <HeadOnHome>{head}</HeadOnHome>
        {/* On a phone the page ends clear of the tab bar, and of the focus pill above it while
            one shows, so the last card never sits under them. Each page sets its own padding.
            The window stands in front of what the head draws on the sky (Home's garden tucks
            under its top edge). */}
        <div className="glass-window relative z-[1] flex min-w-0 flex-1 flex-col rounded-t-window border-x-0 border-b-0 pb-20 max-md:group-has-[[data-focus-pill]]/shell:pb-[calc(11.5rem+env(safe-area-inset-bottom))] md:rounded-window md:border md:pb-0">
          {children}
        </div>
      </main>
      <PageAnnouncer />
    </SkyShell>
  );
}
