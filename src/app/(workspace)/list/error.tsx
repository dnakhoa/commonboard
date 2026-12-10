"use client";

// A list that failed to load says so and offers Retry. It never shows an empty list.
export default function ListError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div
      role="alert"
      className="m-4 flex flex-col items-center gap-4 rounded-2xl border border-line bg-surface px-6 py-14 text-center md:m-8"
    >
      <div className="flex flex-col gap-1">
        <h1 className="text-[17px] font-semibold">We couldn&rsquo;t load your cards</h1>
        <p className="max-w-[520px] text-[14px] leading-[22px] text-ink-soft">
          Something went wrong on our side or with the connection. Your cards haven&rsquo;t changed.
        </p>
      </div>
      <button
        type="button"
        onClick={() => retry()}
        className="flex h-11 items-center rounded-lg bg-accent px-4 text-[13px] font-semibold text-on-accent hover:bg-accent-hover md:h-10"
      >
        Retry
      </button>
    </div>
  );
}
