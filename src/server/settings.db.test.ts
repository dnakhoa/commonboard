import { describe, expect, it } from "vitest";
import { seedPerson, signedOutDb } from "../../test/db/harness";
import { refusal } from "../../test/db/team";
import { readMySettings, setNudgeTime } from "./settings";

describe("The nudge time", () => {
  it("starts at 9:30 pm for someone who never picked one", async () => {
    const person = await seedPerson("never-picked");
    expect(await readMySettings(person.db)).toEqual({ nudgeAt: "21:30" });
  });

  it("keeps the time the person picks, or no nudge at all", async () => {
    const person = await seedPerson("picks");
    await setNudgeTime(person.db, "22:00");
    expect(await readMySettings(person.db)).toEqual({ nudgeAt: "22:00" });
    await setNudgeTime(person.db, null);
    expect(await readMySettings(person.db)).toEqual({ nudgeAt: null });
    await setNudgeTime(person.db, "20:30");
    expect(await readMySettings(person.db)).toEqual({ nudgeAt: "20:30" });
  });

  it("refuses a time that isn't one of the four", async () => {
    const person = await seedPerson("odd-time");
    for (const time of ["21:15", "23:00", "09:30"]) {
      expect(await refusal(setNudgeTime(person.db, time as "21:30"))).toBe(
        "Pick 8:30, 9:00, 9:30 or 10:00 pm, or no nudge.",
      );
    }
    expect(await readMySettings(person.db)).toEqual({ nudgeAt: "21:30" });
  });
});

describe("The nudge time's privacy", () => {
  it("is seen by its owner only and changed only through the function", async () => {
    const owner = await seedPerson("owner");
    const someone = await seedPerson("someone");
    await setNudgeTime(owner.db, null);

    const { data } = await someone.db.from("person_settings").select("user_id, nudge_at");
    expect(data).toEqual([]);
    expect(await readMySettings(someone.db)).toEqual({ nudgeAt: "21:30" });

    // Not even the owner writes the row directly.
    const update = await owner.db.from("person_settings").update({ nudge_at: "22:00" }).eq("user_id", owner.id);
    expect(update.error).not.toBeNull();
    const insert = await someone.db.from("person_settings").insert({ user_id: someone.id, nudge_at: "22:00" });
    expect(insert.error).not.toBeNull();
    expect(await readMySettings(owner.db)).toEqual({ nudgeAt: null });
  });

  it("can't be set by someone who isn't signed in", async () => {
    expect(await refusal(setNudgeTime(signedOutDb(), "22:00"))).toBeDefined();
  });
});
