import Link from "next/link";
import { PixelIcon } from "@/components/pixel-art/pixel-icon";
import { todayIn } from "@/lib/calendar/calendar";
import { cairnStones } from "@/lib/home/cairn";
import { planOrder } from "@/lib/home/evening";
import { greeting } from "@/lib/home/today";
import { listMyDayFinishes } from "@/server/my-day";
import { readMySettings } from "@/server/settings";
import { HomeGarden } from "./home-garden";
import { HomeNudge } from "./home-nudge";
import { readMyClosing } from "./my-closing";
import { readSignedIn } from "./signed-in";

/**
 * Home's head, standing on the sky above the window: the day and a greeting on the workspace's
 * clock, in front of the garden (home-garden.tsx), whose cairn gains a stone for each My Day card
 * done today. From five, when This evening comes first, it offers Close the day, and from the
 * person's nudge time the nudge stands in its place (until Not tonight). Once the day is closed
 * Day closed stands on the sky alone, so no head.
 */
export async function HomeHead() {
  const { db, person, workspace } = await readSignedIn();
  const [{ now, closing }, { nudgeAt }] = await Promise.all([readMyClosing(), readMySettings(db)]);
  if (closing) return null;
  const hello = greeting(now, workspace.timeZone, person.name);
  const evening = planOrder(now, workspace.timeZone)[0] === "evening";
  const today = todayIn(now, workspace.timeZone);
  const stones = cairnStones(await listMyDayFinishes(db, today), today, workspace.timeZone);

  // The garden is drawn first and stands behind the rest, which sits above it (relative z-[1]).
  return (
    <div className="relative flex min-h-[196px] items-start gap-3 px-5 pt-[10px] max-xl:flex-wrap md:min-h-[222px] md:gap-4 md:pt-[26px] md:pr-[22px] md:pl-[28px]">
      <HomeGarden stones={stones} />
      <div className="relative z-[1] min-w-0">
        <p className="m-0 text-[13px] leading-[18px] font-medium text-on-sky-soft">{hello.day}</p>
        <h1 className="m-0 mt-[2px] font-display text-[30px] leading-[34px] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] text-on-sky md:text-[40px] md:leading-[44px]">
          {hello.hello}
        </h1>
      </div>
      <HomeNudge nudgeAt={nudgeAt}>
        {evening && (
          <Link
            href="/close"
            className="relative z-[1] ml-auto flex h-11 flex-none items-center gap-2 self-center rounded-[10px] border border-sky-field-line bg-sky-row-current pr-4 pl-[10px] text-[13px] font-semibold text-on-sky outline-offset-2 focus-visible:outline-2 focus-visible:outline-on-sky"
          >
            <PixelIcon name="tea" scale={2} className="-my-1" />
            Close the day
          </Link>
        )}
      </HomeNudge>
    </div>
  );
}
