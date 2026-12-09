import { PageLoading } from "./page-loading";

const BLOCK = "bg-column animate-pulse motion-reduce:animate-none";

/**
 * Shown while sign-in and the workspace load: the shell's outline (the sidebar's rows, the phone's
 * top bar, the window) in plain colours. The sky waits for the workspace's clock, so nothing here
 * draws one: the right sky is the first sky anyone sees.
 */
export function ShellLoading() {
  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <div aria-hidden="true" className="hidden w-[248px] shrink-0 flex-col gap-[18px] px-3 py-[18px] md:flex">
        <div className={`${BLOCK} rounded-xl h-7 w-36`} />
        <div className={`${BLOCK} h-10 rounded-[14px]`} />
        <div className="flex flex-col gap-[6px]">
          <div className={`${BLOCK} rounded-xl h-8 w-40`} />
          <div className={`${BLOCK} rounded-xl h-8 w-32`} />
          <div className={`${BLOCK} rounded-xl h-8 w-28`} />
        </div>
        <div className="flex flex-col gap-[6px]">
          <div className={`${BLOCK} rounded-xl h-8 w-36`} />
          <div className={`${BLOCK} rounded-xl h-8 w-44`} />
        </div>
      </div>
      <div aria-hidden="true" className="flex h-14 items-center px-4 md:hidden">
        <div className={`${BLOCK} rounded-xl h-7 w-32`} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col md:py-[14px] md:pr-[14px]">
        <div className="flex min-w-0 flex-1 flex-col rounded-t-window border-t border-line bg-surface md:rounded-window md:border">
          {/* The page's own loading frame, which tells assistive tech the page is loading. */}
          <PageLoading />
        </div>
      </div>
    </div>
  );
}
