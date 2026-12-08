import { Suspense } from "react";
import { FocusProvider } from "@/components/focus/focus-timer";
import { Sidebar, SidebarPlaceholder } from "./sidebar";

// The app shell: the light workspace sidebar beside the page on wide screens; on a phone a top
// bar above it and a tab bar below. The navigation reads the session, so it streams in behind
// its own boundary and the rest of the shell renders at once. Each page sets its own padding.
// The focus timer runs across every page, so it lives here.
export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <FocusProvider>
      <div className="flex min-h-screen flex-col md:flex-row">
        <Suspense fallback={<SidebarPlaceholder />}>
          <Sidebar />
        </Suspense>
        <main className="flex min-w-0 flex-1 flex-col pb-20 md:pb-0">{children}</main>
      </div>
    </FocusProvider>
  );
}
