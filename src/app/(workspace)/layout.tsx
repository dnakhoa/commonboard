import { Suspense } from "react";
import { Sidebar, SidebarPlaceholder } from "./sidebar";

// The app shell: dark workspace sidebar beside the grey canvas. The sidebar reads the session,
// so it streams in behind its own boundary and the rest of the shell renders at once.
export default function WorkspaceLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen">
      <Suspense fallback={<SidebarPlaceholder />}>
        <Sidebar />
      </Suspense>
      <main className="flex min-w-0 flex-1 flex-col gap-4 px-6 pt-5 pb-12">{children}</main>
    </div>
  );
}
