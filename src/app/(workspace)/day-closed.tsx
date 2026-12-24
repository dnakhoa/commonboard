import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { PixelSprite } from "@/components/pixel-art/pixel-sprite";
import { tea } from "@/components/pixel-art/sprites";
import { addDays } from "@/lib/calendar/calendar";
import { closedLine, FEELINGS, feltLine } from "@/lib/home/close-day";
import { dayText } from "@/lib/home/day-text";
import { type DayClosing, listDoneToday } from "@/server/day-closings";
import { listMyDayByPart } from "@/server/my-day";
import { listMyWork } from "@/server/work";
import { CopyTheDay } from "./copy-the-day";
import { OpenTheDayAgain } from "./open-the-day-again";
import { readSignedIn } from "./signed-in";

/**
 * Day closed: what Home (and Close the day's own link) shows once the day has a closing, until the
 * next day. It stands on the sky, not in the window: a bowl of tea, the words for what tomorrow starts
 * with, the cards waiting for tomorrow, how the day felt and the person's line, and ways to copy
 * the day as text and to open it again.
 */
export async function DayClosed({ closing }: { closing: DayClosing }) {
  const { db, me, workspace } = await readSignedIn();
  const [work, tomorrow, done] = await Promise.all([
    listMyWork(db, workspace.id),
    listMyDayByPart(db, addDays(closing.day, 1)),
    listDoneToday(db, workspace.id, closing.day, me),
  ]);
  const byId = new Map(work.map((card) => [card.id, card]));
  const kept = [...tomorrow.day, ...tomorrow.evening].flatMap((id) => byId.get(id) ?? []);
  const text = dayText(closing.day, done, kept);
  const face = FEELINGS.find((f) => f.value === closing.feeling);

  return (
    <div data-on-sky className="flex w-full flex-col px-5 pt-1 pb-10 md:px-9 md:pt-10">
      <div className="mx-auto flex w-full max-w-[620px] flex-col items-center text-center">
        <PixelSprite sprite={tea} className="block size-24 flex-none max-md:size-16" />
        <h1 className="mt-[18px] mb-[10px] font-display text-[30px] leading-[34px] font-semibold tracking-[-0.02em] text-on-sky md:text-[40px] md:leading-[44px]">
          Day closed
        </h1>
        <p className="m-0 text-[15px] leading-[23px] text-on-sky-soft md:text-[17px] md:leading-[26px]">
          {closedLine(kept.length)}
        </p>

        {kept.length > 0 && (
          <section
            aria-labelledby="waiting-for-tomorrow"
            className="mt-6 w-full rounded-window border border-sky-field-line bg-sky-field px-[22px] py-5 text-left backdrop-blur-[14px] md:mt-[30px]"
          >
            <h2
              id="waiting-for-tomorrow"
              className="m-0 mb-3 font-sans text-[12px] leading-4 font-semibold tracking-[0.08em] text-on-sky-faint uppercase"
            >
              Waiting for tomorrow<span className="max-md:hidden"> morning</span>
            </h2>
            <ul className="m-0 list-none p-0">
              {kept.map((card) => (
                <li key={card.id} className="flex items-center gap-3 py-2 text-[15px] leading-5 font-medium text-on-sky">
                  <span aria-hidden="true" className="size-[22px] flex-none rounded-full border-2 border-on-sky/45" />
                  <span className="min-w-0 [overflow-wrap:anywhere]">{card.title}</span>
                  <span className="ml-auto flex-none text-[12px] font-normal text-on-sky-faint max-md:sr-only">
                    {card.board.name}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {(face || closing.line) && (
          <div className="mt-[14px] flex w-full items-center gap-[14px] rounded-2xl bg-surface px-[18px] py-[14px] text-left text-ink">
            {face && <PixelIcon name={face.face} scale={3} className="max-md:size-8" />}
            <div className="min-w-0">
              {face && <p className="m-0 text-[12px] leading-4 font-semibold text-ink-muted">{feltLine(face.value)}</p>}
              {closing.line && (
                <q className="text-[14px] leading-[22px] font-medium [overflow-wrap:anywhere] text-ink-soft md:text-[15px]">
                  {closing.line}
                </q>
              )}
            </div>
          </div>
        )}

        <div className="mt-[22px] flex flex-wrap justify-center gap-[10px]">
          {text && <CopyTheDay text={text} />}
          <OpenTheDayAgain day={closing.day} />
        </div>
      </div>
    </div>
  );
}
