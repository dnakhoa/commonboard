import { LogoMark } from "@/components/logo-mark";
import { PixelSprite } from "@/components/pixel-art/pixel-sprite";
import { tea } from "@/components/pixel-art/sprites";

// A picture of Home's window, drawn rather than screenshotted so it always wears the app's
// current look: the landing's product window rises over the garden the way Home's window does.
// It is an illustration of made-up cards, so screen readers get one description of it.

const MY_DAY = [
  ["bg-board-lavender", "Redesign the onboarding pack", "Team board", "Doing", "Today"],
  ["bg-board-mint", "Quarterly report for the board", "Team board", "Doing", "Thursday"],
  ["bg-board-peach", "Draft the spring newsletter", "Home", "To do", "Friday"],
] as const;

const WEEK = [
  ["Mon", 14],
  ["Tue", 15],
  ["Wed", 16],
  ["Thu", 17],
  ["Fri", 18],
  ["Sat", 19],
  ["Sun", 20],
] as const;

export function HomePreview() {
  return (
    <div
      role="img"
      aria-label="CommonBoard’s Home: a box to add something, three cards on My Day, This evening, Someday and the week ahead"
      className="glass-window rounded-[30px] p-[10px]"
    >
      <div className="flex overflow-hidden rounded-[22px] bg-surface">
        <div className="flex w-[190px] flex-none flex-col gap-[6px] bg-white/55 px-[14px] py-[18px] text-[13px] font-medium text-ink-soft max-lg:hidden dark:bg-white/5">
          <span className="mb-[10px] flex items-center gap-2 font-semibold text-ink">
            <LogoMark size={22} />
            CommonBoard
          </span>
          <span className="rounded-[10px] bg-surface px-[10px] py-[9px] font-semibold text-ink">Home</span>
          <span className="px-[10px] py-[9px]">Calendar</span>
          <span className="px-[10px] py-[9px]">List</span>
          <span className="px-[10px] pt-[14px] pb-[6px] text-[11px] text-ink-muted">Boards</span>
          <span className="flex items-center gap-2 px-[10px] py-[9px]">
            <i className="size-2 rounded-[3px] bg-board-peach-mark" />
            Team board
          </span>
          <span className="flex items-center gap-2 px-[10px] py-[9px]">
            <i className="size-2 rounded-[3px] bg-board-lime-mark" />
            Home
          </span>
        </div>

        <div className="flex min-w-0 flex-1 gap-7 p-[18px] md:px-[30px] md:py-[26px]">
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="flex items-center gap-[10px] rounded-[14px] border border-line bg-surface py-2 pr-2 pl-4">
              <span className="flex-1 truncate text-[14px] text-ink-faint">Add something…</span>
              <span className="rounded-[10px] bg-accent px-[14px] py-[9px] text-[13px] font-semibold text-on-accent">+ Add</span>
            </div>
            <div className="flex items-baseline gap-[10px]">
              <span className="text-[18px] font-semibold text-ink">My Day</span>
              <span className="truncate text-[12px] text-ink-muted">Up to three. It clears each morning.</span>
            </div>
            <div className="flex gap-[10px]">
              {MY_DAY.map(([colour, title, board, column, when], i) => (
                <div
                  key={title}
                  className={`${colour} flex min-h-24 min-w-0 flex-1 flex-col gap-2 rounded-2xl px-[14px] py-3 md:min-h-28 ${i === 2 ? "max-md:hidden" : ""}`}
                >
                  <span className="self-start truncate rounded-full bg-white px-2 py-[3px] text-[10.5px] font-medium text-ink-soft dark:bg-white/12">
                    <span className="max-md:hidden">{board} · </span>
                    {column}
                  </span>
                  <span className="text-[14px] leading-[1.3] font-semibold text-ink">{title}</span>
                  <span className="mt-auto text-[11px] font-medium text-ink-muted">{when}</span>
                </div>
              ))}
            </div>
            <div className="flex gap-[10px]">
              <div className="relative min-h-24 flex-1 rounded-2xl bg-[linear-gradient(160deg,#2f4152,#26303b)] px-4 py-[14px] text-white">
                <div className="text-[16px] font-semibold">This evening</div>
                <div className="mt-[2px] text-[12px] opacity-70">Up to two small things.</div>
                <div className="mt-[10px] inline-flex rounded-full bg-white/12 px-[10px] py-[5px] text-[12px] font-medium">
                  Call the venue back
                </div>
                <PixelSprite sprite={tea} className="absolute top-[10px] right-3 size-16" />
              </div>
              <div className="min-h-24 flex-1 rounded-2xl bg-board-lime px-4 py-[14px] max-md:hidden">
                <div className="text-[16px] font-semibold text-board-lime-ink">Someday</div>
                <div className="mt-[2px] text-[12px] text-ink-muted">Set aside on every board.</div>
                <div className="mt-[10px] inline-flex rounded-full bg-white px-[10px] py-[5px] text-[12px] font-medium text-ink dark:bg-white/12">
                  Rebuild the intranet
                </div>
              </div>
            </div>
          </div>

          <div className="flex w-[230px] flex-none flex-col gap-3 max-xl:hidden">
            <span className="text-[14px] font-semibold text-ink">This week</span>
            <div className="flex justify-between text-center text-[11px] leading-normal font-medium text-ink-muted">
              {WEEK.map(([day, date]) => (
                <span
                  key={day}
                  className={`px-[5px] py-1 ${day === "Wed" ? "rounded-[10px] border-[1.5px] border-[#e3a38f] text-danger" : ""}`}
                >
                  {day}
                  <br />
                  <b className="text-[13px] text-ink">{date}</b>
                </span>
              ))}
            </div>
            <span className="mt-2 text-[14px] font-semibold text-ink">Your boards</span>
            <div className="flex items-center gap-[10px]">
              <span className="grid size-[38px] place-items-center rounded-[10px] bg-board-peach">
                <span className="block h-[26px] w-[15px] bg-[url(/art/zen/garden/lantern.svg)] bg-contain bg-no-repeat" />
              </span>
              <span className="text-[13px] leading-[1.3] font-semibold text-ink">
                Team board
                <br />
                <span className="text-[11px] font-normal text-ink-muted">3 doing · 2 waiting · 2 done</span>
              </span>
            </div>
            <div className="flex h-1 gap-[3px]">
              <i className="flex-[3] rounded bg-type-doing" />
              <i className="flex-[2] rounded bg-type-waiting" />
              <i className="flex-[2] rounded bg-type-done" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
