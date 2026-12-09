import Link from "next/link";
import { FluentEmoji } from "@/components/fluent-emoji";
import { planOrder } from "@/lib/home/evening";
import { greeting } from "@/lib/home/today";
import { readMySettings } from "@/server/settings";
import { HomeNudge } from "./home-nudge";
import { readMyClosing } from "./my-closing";
import { readSignedIn } from "./signed-in";

/**
 * Home's head, standing on the sky above the window: the day and a greeting on the workspace's
 * clock, under a sun until five and a moon from then, when This evening comes first. From five it
 * offers Close the day, and from the person's nudge time the nudge stands in its place (until Not
 * tonight). Once the day is closed Day closed stands on the sky alone, so no head.
 */
export async function HomeHead() {
  const { db, person, workspace } = await readSignedIn();
  const [{ now, closing }, { nudgeAt }] = await Promise.all([readMyClosing(), readMySettings(db)]);
  if (closing) return null;
  const hello = greeting(now, workspace.timeZone, person.name);
  const evening = planOrder(now, workspace.timeZone)[0] === "evening";

  return (
    <div className="flex items-end gap-3 px-5 pt-2 pb-[18px] max-xl:flex-wrap md:items-center md:gap-4 md:pt-4 md:pr-[22px] md:pb-5 md:pl-[14px]">
      <FluentEmoji name={evening ? "crescent_moon" : "sun"} size={72} className="max-md:size-[52px]" />
      <div className="min-w-0">
        <p className="m-0 text-[13px] leading-[18px] font-medium text-on-sky-soft">{hello.day}</p>
        <h1 className="m-0 mt-[2px] font-display text-[30px] leading-[34px] font-semibold tracking-[-0.02em] [overflow-wrap:anywhere] text-on-sky md:text-[40px] md:leading-[44px]">
          {hello.hello}
        </h1>
      </div>
      <HomeNudge nudgeAt={nudgeAt}>
        {evening && (
          <Link
            href="/close"
            className="ml-auto flex h-11 flex-none items-center gap-2 self-center rounded-[10px] border border-sky-field-line bg-sky-row-current pr-4 pl-[10px] text-[13px] font-semibold text-on-sky outline-offset-2 focus-visible:outline-2 focus-visible:outline-on-sky"
          >
            <FluentEmoji name="teacup_without_handle" size={22} />
            Close the day
          </Link>
        )}
      </HomeNudge>
    </div>
  );
}
