import { describe, expect, it } from "vitest";
import { parseCapture } from "./capture";

// Wednesday 9 December 2026.
const TODAY = "2026-12-09";

describe("parseCapture", () => {
  it("keeps plain words as the title, first letter capitalised", () => {
    expect(parseCapture("water the plants", TODAY)).toEqual({
      title: "Water the plants",
      pickFor: null,
      due: null,
      someday: false,
    });
  });

  it("reads tonight as This evening and takes it out of the title", () => {
    expect(parseCapture("water plants tonight", TODAY)).toEqual({
      title: "Water plants",
      pickFor: "evening",
      due: null,
      someday: false,
    });
  });

  it("reads evening and eve as This evening too", () => {
    expect(parseCapture("stretch evening", TODAY).pickFor).toBe("evening");
    expect(parseCapture("eve stretch", TODAY)).toMatchObject({ title: "Stretch", pickFor: "evening" });
  });

  it("reads today as My Day", () => {
    expect(parseCapture("pay rent today", TODAY)).toMatchObject({ title: "Pay rent", pickFor: "day", due: null });
  });

  it("reads tomorrow, tmr and tmrw as due tomorrow, without picking the card", () => {
    for (const word of ["tomorrow", "tmr", "tmrw"]) {
      expect(parseCapture(`book dentist ${word}`, TODAY)).toEqual({
        title: "Book dentist",
        pickFor: null,
        due: "2026-12-10",
        someday: false,
      });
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
    expect(parseCapture("call mum fri evening", TODAY)).toEqual({
      title: "Call mum",
      pickFor: "evening",
      due: "2026-12-11",
      someday: false,
    });
    expect(parseCapture("sun cream", TODAY)).toEqual({ title: "Sun cream", pickFor: null, due: null, someday: false });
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
    expect(parseCapture("learn the cello someday", TODAY)).toEqual({
      title: "Learn the cello",
      pickFor: null,
      due: null,
      someday: true,
    });
  });

  it("reads several words at once, in any case", () => {
    expect(parseCapture("call mum Fri EVENING", TODAY)).toEqual({
      title: "Call mum",
      pickFor: "evening",
      due: "2026-12-11",
      someday: false,
    });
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
    expect(parseCapture("  tonight  ", TODAY)).toEqual({ title: "", pickFor: "evening", due: null, someday: false });
    expect(parseCapture("", TODAY)).toEqual({ title: "", pickFor: null, due: null, someday: false });
  });

  it("lets someday win over My Day and This evening, keeping the due day", () => {
    expect(parseCapture("paint the shed tonight someday fri", TODAY)).toEqual({
      title: "Paint the shed",
      pickFor: null,
      due: "2026-12-11",
      someday: true,
    });
  });

  it("goes by the last word when two say different things", () => {
    expect(parseCapture("stretch today tonight", TODAY).pickFor).toBe("evening");
    expect(parseCapture("bins fri tomorrow", TODAY).due).toBe("2026-12-10");
  });
});
