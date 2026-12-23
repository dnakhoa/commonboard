/** A page that failed to load says so and offers Retry, so it never looks like an empty one. */
export function LoadFailed({ what, unchanged, retry }: { what: string; unchanged: string; retry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-4 text-center">
      <div className="flex flex-col gap-1">
        <h1 className="text-[17px] font-semibold">We couldn&rsquo;t load {what}</h1>
        <p className="max-w-[520px] text-[14px] leading-[22px] text-ink-soft">
          Something went wrong on our side or with the connection. {unchanged}
        </p>
      </div>
      <button
        type="button"
        onClick={() => retry()}
        className="flex h-11 items-center rounded-lg bg-accent px-4 text-[13px] font-semibold text-on-accent hover:bg-accent-hover md:pointer-fine:h-10"
      >
        Retry
      </button>
    </div>
  );
}

/** The same in the workspace's window, on a card of its own. */
export function PageFailed(props: Parameters<typeof LoadFailed>[0]) {
  return (
    <div className="m-4 rounded-2xl border border-line bg-surface px-6 py-14 text-ink md:m-8">
      <LoadFailed {...props} />
    </div>
  );
}
