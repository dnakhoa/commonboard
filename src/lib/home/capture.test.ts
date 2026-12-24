import { describe, expect, it } from "vitest";
import { parseCapture } from "./capture";

// Wednesday 9 December 2026.
const TODAY = "2026-12-09";

/** What a line of plain words asks for, beside its title. */
const NOTHING = { pickFor: null, due: null, repeats: null, someday: false, boardId: null };

describe("parseCapture", () => {
  it("keeps plain words as the title, first letter capitalised", () => {
    expect(parseCapture("water the plants", TODAY)).toEqual({ ...NOTHING, title: "Water the plants" });
  });

  it("reads tonight as This evening and takes it out of the title", () => {
    expect(parseCapture("water plants tonight", TODAY)).toEqual({ ...NOTHING, title: "Water plants", pickFor: "evening" });
  });

  it("reads evening as This evening too, and leaves New Year's Eve and Eve alone", () => {
    expect(parseCapture("stretch evening", TODAY).pickFor).toBe("evening");
    expect(parseCapture("food for New Year's Eve", TODAY)).toEqual({ ...NOTHING, title: "Food for New Year's Eve" });
    expect(parseCapture("call Eve about rent", TODAY)).toEqual({ ...NOTHING, title: "Call Eve about rent" });
  });

  it("reads today as My Day", () => {
    expect(parseCapture("pay rent today", TODAY)).toMatchObject({ title: "Pay rent", pickFor: "day", due: null });
  });

  it("reads tomorrow, tmr and tmrw as due tomorrow, without picking the card", () => {
    for (const word of ["tomorrow", "tmr", "tmrw"]) {
      expect(parseCapture(`book dentist ${word}`, TODAY)).toEqual({ ...NOTHING, title: "Book dentist", due: "2026-12-10" });
    }
  });

  it("reads a weekday as due on the next such day", () => {
    expect(parseCapture("call mum fri", TODAY)).toMatchObject({ title: "Call mum", due: "2026-12-11" });
    expect(parseCapture("call mum friday", TODAY).due).toBe("2026-12-11");
    expect(parseCapture("bins mon", TODAY).due).toBe("2026-12-14");
    expect(parseCapture("bins tuesday", TODAY).due).toBe("2026-12-15");
    expect(parseCapture("bins thu", TODAY).due).toBe("2026-12-10");
    expect(parseCapture("bins sunday", TODAY).due).toBe("2026-12-13");
  });

  it("reads a short weekday as a day only when every word after it plans too", () => {
    expect(parseCapture("call mum fri evening", TODAY)).toEqual({ ...NOTHING, title: "Call mum", pickFor: "evening", due: "2026-12-11" });
    expect(parseCapture("sun cream", TODAY)).toEqual({ ...NOTHING, title: "Sun cream" });
    expect(parseCapture("buy sun cream fri", TODAY)).toMatchObject({ title: "Buy sun cream", due: "2026-12-11" });
    expect(parseCapture("sat nav update", TODAY)).toMatchObject({ title: "Sat nav update", due: null });
    expect(parseCapture("wed. invite to Sam", TODAY)).toMatchObject({ title: "Wed. invite to Sam", due: null });
    expect(parseCapture("tue thurs report", TODAY)).toMatchObject({ title: "Tue thurs report", due: null });
    expect(parseCapture("report tue, someday", TODAY)).toMatchObject({ title: "Report", due: "2026-12-15", someday: true });
  });

  it("reads a full weekday name as a day wherever it stands", () => {
    expect(parseCapture("friday call mum", TODAY)).toMatchObject({ title: "Call mum", due: "2026-12-11" });
    expect(parseCapture("sunday roast prep", TODAY)).toMatchObject({ title: "Roast prep", due: "2026-12-13" });
  });

  it("never reads a weekday as today: today's own name means a week on", () => {
    expect(parseCapture("bins wed", TODAY).due).toBe("2026-12-16");
    expect(parseCapture("bins wednesday", TODAY).due).toBe("2026-12-16");
  });

  it("reads someday as for the board's Someday column", () => {
    expect(parseCapture("learn the cello someday", TODAY)).toEqual({ ...NOTHING, title: "Learn the cello", someday: true });
  });

  it("reads several words at once, in any case", () => {
    expect(parseCapture("call mum Fri EVENING", TODAY)).toEqual({ ...NOTHING, title: "Call mum", pickFor: "evening", due: "2026-12-11" });
  });

  it("counts a word after its trailing punctuation is stripped", () => {
    expect(parseCapture("pay rent, tomorrow!", TODAY)).toMatchObject({ title: "Pay rent", due: "2026-12-10" });
    expect(parseCapture("tonight: stretch", TODAY)).toMatchObject({ title: "Stretch", pickFor: "evening" });
  });

  it("counts a word only when it stands alone", () => {
    expect(parseCapture("todays news", TODAY)).toMatchObject({ title: "Todays news", pickFor: null });
    expect(parseCapture("plan someday-trip", TODAY)).toMatchObject({ title: "Plan someday-trip", someday: false });
    expect(parseCapture("Monday.com invoices", TODAY)).toMatchObject({ title: "Monday.com invoices", due: null });
    expect(parseCapture("read about constructor tostring", TODAY).title).toBe("Read about constructor tostring");
  });

  it("keeps the title's own punctuation", () => {
    expect(parseCapture("why is the boiler loud?", TODAY).title).toBe("Why is the boiler loud?");
  });

  it("leaves a title that starts with a capital inside its first word as it is", () => {
    expect(parseCapture("iPhone screen fri", TODAY).title).toBe("iPhone screen");
  });

  it("gives an empty title when only plan words were typed", () => {
    expect(parseCapture("  tonight  ", TODAY)).toEqual({ ...NOTHING, title: "", pickFor: "evening" });
    expect(parseCapture("", TODAY)).toEqual({ ...NOTHING, title: "" });
  });

  it("lets someday win over My Day and This evening, keeping the due day", () => {
    expect(parseCapture("paint the shed tonight someday fri", TODAY)).toEqual({ ...NOTHING, title: "Paint the shed", due: "2026-12-11", someday: true });
  });

  it("goes by the last word when two say different things", () => {
    expect(parseCapture("stretch today tonight", TODAY).pickFor).toBe("evening");
    expect(parseCapture("bins fri tomorrow", TODAY).due).toBe("2026-12-10");
  });

  it("takes the small words that lead to a day out of the title with it", () => {
    expect(parseCapture("pay rent by friday", TODAY)).toEqual({ ...NOTHING, title: "Pay rent", due: "2026-12-11" });
    expect(parseCapture("stretch this evening", TODAY)).toMatchObject({ title: "Stretch", pickFor: "evening" });
    expect(parseCapture("on friday call mum", TODAY)).toMatchObject({ title: "Call mum", due: "2026-12-11" });
    expect(parseCapture("slides due on mon", TODAY)).toMatchObject({ title: "Slides", due: "2026-12-14" });
    expect(parseCapture("log on", TODAY)).toMatchObject({ title: "Log on", due: null });
    expect(parseCapture("what is this for", TODAY).title).toBe("What is this for");
  });

  it("reads a date, this year or the next one with it still to come", () => {
    for (const words of ["3 jan", "3rd jan", "jan 3", "3 january", "on the 3rd of january", "3 jan 2027"]) {
      expect(parseCapture(`book flights ${words}`, TODAY)).toMatchObject({ title: "Book flights", due: "2027-01-03" });
    }
    expect(parseCapture("party 24 dec", TODAY).due).toBe("2026-12-24");
    expect(parseCapture("party 9 dec", TODAY).due).toBe("2026-12-09");
    expect(parseCapture("party 8 dec", TODAY).due).toBe("2027-12-08");
    expect(parseCapture("leap 29 feb", TODAY).due).toBe("2028-02-29");
    expect(parseCapture("file return 3 jan 2026", TODAY).due).toBe("2026-01-03");
  });

  it("keeps what only looks like a date", () => {
    expect(parseCapture("order 31 feb", TODAY)).toMatchObject({ title: "Order 31 feb", due: null });
    expect(parseCapture("3 jan invoice", TODAY)).toMatchObject({ title: "3 jan invoice", due: null });
    expect(parseCapture("chapter 3 mar", TODAY).due).toBe("2027-03-03");
    expect(parseCapture("we may", TODAY)).toMatchObject({ title: "We may", due: null });
    expect(parseCapture("order 40 dec", TODAY)).toMatchObject({ title: "Order 40 dec", due: null });
  });

  it("reads how long from now", () => {
    expect(parseCapture("check seedlings in 3 days", TODAY)).toMatchObject({ title: "Check seedlings", due: "2026-12-12" });
    expect(parseCapture("check seedlings in a week", TODAY).due).toBe("2026-12-16");
    expect(parseCapture("check seedlings in 2 weeks", TODAY).due).toBe("2026-12-23");
    expect(parseCapture("check seedlings in 1 month", TODAY).due).toBe("2027-01-09");
    expect(parseCapture("renew in 1 month", "2027-01-31").due).toBe("2027-02-28");
    expect(parseCapture("run 5 km in 30 minutes", TODAY)).toMatchObject({ title: "Run 5 km in 30 minutes", due: null });
  });

  it("reads next week, next month, a day in next week and the weekend", () => {
    expect(parseCapture("plan trip next week", TODAY)).toMatchObject({ title: "Plan trip", due: "2026-12-14" });
    expect(parseCapture("plan trip next month", TODAY).due).toBe("2027-01-01");
    expect(parseCapture("plan trip next friday", TODAY).due).toBe("2026-12-18");
    expect(parseCapture("plan trip next sun", TODAY).due).toBe("2026-12-20");
    expect(parseCapture("mow lawn this weekend", TODAY)).toMatchObject({ title: "Mow lawn", due: "2026-12-12" });
    expect(parseCapture("mow lawn this weekend", "2026-12-13").due).toBe("2026-12-13"); // a Sunday: not the day before
    expect(parseCapture("weekend bag", TODAY)).toMatchObject({ title: "Weekend bag", due: null });
    expect(parseCapture("what comes next", TODAY).title).toBe("What comes next");
  });

  it("reads how often it repeats", () => {
    expect(parseCapture("water plants every week", TODAY)).toEqual({ ...NOTHING, title: "Water plants", repeats: "weekly" });
    expect(parseCapture("stretch every day", TODAY).repeats).toBe("daily");
    expect(parseCapture("standup every weekday", TODAY).repeats).toBe("weekdays");
  });

  it("reads a weekday to repeat on: weekly, due on the first one there is", () => {
    // TODAY is a Wednesday.
    expect(parseCapture("bins out every friday", TODAY)).toEqual({
      ...NOTHING,
      title: "Bins out",
      repeats: "weekly",
      due: "2026-12-11",
    });
    expect(parseCapture("team lunch every wed", TODAY)).toMatchObject({ title: "Team lunch", repeats: "weekly", due: TODAY });
    expect(parseCapture("every friday lunch menu", TODAY)).toMatchObject({ title: "Lunch menu", repeats: "weekly", due: "2026-12-11" });
    expect(parseCapture("every fri lunch menu", TODAY)).toMatchObject({ title: "Every fri lunch menu", repeats: null });
    expect(parseCapture("stretch daily, tomorrow", TODAY)).toMatchObject({ title: "Stretch", repeats: "daily", due: "2026-12-10" });
    expect(parseCapture("daily report", TODAY)).toMatchObject({ title: "Daily report", repeats: null });
    expect(parseCapture("thank every week lead", TODAY)).toMatchObject({ title: "Thank every week lead", repeats: null });
  });

  it("sends the card to the board named with #", () => {
    const boards = [
      { id: "tasks", name: "Office move tasks" },
      { id: "office", name: "Office move" },
      { id: "site", name: "Website refresh" },
    ];
    expect(parseCapture("new logo #web fri", TODAY, boards)).toMatchObject({ title: "New logo", boardId: "site", due: "2026-12-11" });
    expect(parseCapture("#refresh new logo", TODAY, boards)).toMatchObject({ title: "New logo", boardId: "site" });
    expect(parseCapture("van #office", TODAY, boards).boardId).toBe("office");
    expect(parseCapture("van #officemovetasks", TODAY, boards).boardId).toBe("tasks");
    expect(parseCapture("van #tasks", TODAY, boards).boardId).toBe("tasks");
    expect(parseCapture("fix issue #42", TODAY, boards)).toMatchObject({ title: "Fix issue #42", boardId: null });
    expect(parseCapture("fix #", TODAY, boards)).toMatchObject({ title: "Fix #", boardId: null });
  });
});
