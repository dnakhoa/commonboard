import { type CardFace } from "@/lib/cards/card-face";
import type { CardState } from "@/lib/boards/column-types";

/** The one card design, used wherever a card appears. Topic edges arrive with topics. */
export function CardTile({
  title,
  state,
  face,
  pending = false,
  moving = false,
  problem,
}: {
  title: string;
  state: CardState;
  face: CardFace;
  /** Shown faded until the server confirms the card. */
  pending?: boolean;
  /** Shown faded until the server confirms the card's move. */
  moving?: boolean;
  /** Why the card's last move was refused, with a way to try it again. */
  problem?: { reason: string; onRetry: () => void };
}) {
  return (
    <article
      aria-busy={pending || moving || undefined}
      className={`relative flex flex-col gap-2 rounded-[10px] border bg-white py-[10px] pr-3 pl-[15px] shadow-[0_1px_2px_rgba(4,16,45,0.06),0_1px_3px_rgba(4,16,45,0.08)] ${problem ? "border-danger" : "border-card-line"} ${pending || moving ? "opacity-60" : ""}`}
    >
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] rounded-l-[10px] bg-line" />
      <h3
        className={`line-clamp-3 text-[14px] leading-5 font-bold tracking-[-0.005em] break-words ${face.history ? "text-ink-muted" : "text-ink"}`}
      >
        {title}
      </h3>
      <div className="flex items-center gap-[10px] text-[12px] leading-4 text-ink-muted">
        {pending ? (
          <span className="font-semibold">Adding…</span>
        ) : (
          face.metaLabel && (
            <span
              className={`inline-flex items-center gap-1 font-semibold tabular-nums ${state === "done" ? "text-done" : ""}`}
            >
              {state === "done" && (
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.6"
                  aria-hidden="true"
                >
                  <path d="M4 12l5 5L20 6" />
                </svg>
              )}
              {face.metaLabel}
            </span>
          )
        )}
        <span className="ml-auto inline-flex size-6 flex-none items-center justify-center rounded-full bg-[#f0f1f3] text-[10px] font-extrabold text-ink-soft">
          <span aria-hidden="true">–</span>
          <span className="sr-only">Not assigned</span>
        </span>
      </div>
      {problem && (
        <div className="flex items-center gap-2 border-t border-line pt-2">
          <p role="alert" className="min-w-0 flex-1 text-[12px] leading-4 font-semibold text-danger">
            {problem.reason}
          </p>
          <button
            type="button"
            onClick={problem.onRetry}
            className="flex h-8 flex-none items-center rounded-lg border border-line px-3 text-[12px] font-bold text-ink hover:bg-ghost-hover"
          >
            Retry
          </button>
        </div>
      )}
    </article>
  );
}
