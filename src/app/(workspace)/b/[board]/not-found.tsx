import Link from "next/link";

// The one answer for a board that doesn't exist and a board the person can't open, so the page
// never reveals which boards exist.
export default function BoardNotFound() {
  return (
    <div className="m-4 flex flex-col items-center gap-4 rounded-2xl border border-line bg-surface px-6 py-14 text-center md:m-8">
      <div className="flex flex-col gap-1">
        <h1 className="text-[17px] font-semibold">Board not found</h1>
        <p className="max-w-[520px] text-[14px] leading-[22px] text-ink-soft">
          This board doesn&rsquo;t exist, or you haven&rsquo;t been added to it. If you think you
          should see it, ask a workspace admin to add you.
        </p>
      </div>
      <Link
        href="/"
        className="flex h-10 items-center rounded-lg border border-line bg-surface px-4 text-[13px] font-semibold text-ink hover:bg-ghost-hover"
      >
        Go to home
      </Link>
    </div>
  );
}
