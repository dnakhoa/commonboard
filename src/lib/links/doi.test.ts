import { describe, expect, it } from "vitest";
import { citationTitle, doiUrl, findDoi } from "./doi";

describe("finding a DOI in shared text", () => {
  it("finds a bare DOI", () => {
    expect(findDoi("10.1145/3292500.3330724")).toBe("10.1145/3292500.3330724");
  });

  it("finds one written after doi:", () => {
    expect(findDoi("doi:10.1038/s41586-020-2649-2")).toBe("10.1038/s41586-020-2649-2");
    expect(findDoi("DOI: 10.1038/s41586-020-2649-2")).toBe("10.1038/s41586-020-2649-2");
  });

  it("finds one in a doi.org link, with or without its scheme", () => {
    expect(findDoi("https://doi.org/10.1287/trsc.2022.1187")).toBe("10.1287/trsc.2022.1187");
    expect(findDoi("http://dx.doi.org/10.1287/trsc.2022.1187")).toBe("10.1287/trsc.2022.1187");
    expect(findDoi("doi.org/10.1287/trsc.2022.1187")).toBe("10.1287/trsc.2022.1187");
  });

  it("undoes a doi.org link's percent-encoding", () => {
    expect(findDoi("https://doi.org/10.1000%2F182")).toBe("10.1000/182");
  });

  it("finds one in the middle of a sentence", () => {
    expect(findDoi("Worth reading: https://doi.org/10.1145/3292500.3330724 for the dispatch model")).toBe(
      "10.1145/3292500.3330724",
    );
  });

  it("drops the punctuation that follows it", () => {
    expect(findDoi("See 10.1145/3292500.3330724.")).toBe("10.1145/3292500.3330724");
    expect(findDoi("(doi:10.1145/3292500.3330724),")).toBe("10.1145/3292500.3330724");
    expect(findDoi("“https://doi.org/10.1145/3292500.3330724”")).toBe("10.1145/3292500.3330724");
  });

  it("keeps brackets that are part of the DOI", () => {
    expect(findDoi("10.1016/S0140-6736(20)30183-5")).toBe("10.1016/S0140-6736(20)30183-5");
    expect(findDoi("(10.1016/S0140-6736(20)30183-5)")).toBe("10.1016/S0140-6736(20)30183-5");
  });

  it("doesn't take a DOI-like path on another site for a DOI", () => {
    expect(findDoi("https://example.com/archive/10.2020/notes")).toBeNull();
  });

  it("finds nothing in text without one", () => {
    expect(findDoi("")).toBeNull();
    expect(findDoi("Buy milk")).toBeNull();
    expect(findDoi("https://example.com/article")).toBeNull();
    expect(findDoi("10.1145/")).toBeNull();
    expect(findDoi("version 10.12/3")).toBeNull();
  });
});

describe("a DOI's link", () => {
  it("opens the DOI at doi.org", () => {
    expect(doiUrl("10.1145/3292500.3330724")).toBe("https://doi.org/10.1145/3292500.3330724");
  });

  it("encodes characters a link can't carry", () => {
    expect(doiUrl("10.1002/(SICI)1097#x<1>")).toBe("https://doi.org/10.1002/(SICI)1097%23x%3C1%3E");
  });
});

describe("a citation title", () => {
  const title = ["A Deep Value-network Based Approach for Multi-Driver Order Dispatching"];
  const issued = { "date-parts": [[2019, 7, 25]] };

  it("names the first author and et al. for three or more", () => {
    const work = { title, issued, author: [{ family: "Tang" }, { family: "Qin" }, { family: "Zhang" }] };

    expect(citationTitle(work)).toBe(
      "Tang et al. 2019: A Deep Value-network Based Approach for Multi-Driver Order Dispatching",
    );
  });

  it("names a single author alone", () => {
    expect(citationTitle({ title: ["Order dispatching"], issued, author: [{ family: "Tang", given: "X." }] })).toBe(
      "Tang 2019: Order dispatching",
    );
  });

  it("names both of two authors", () => {
    expect(citationTitle({ title: ["Order dispatching"], issued, author: [{ family: "Tang" }, { family: "Qin" }] })).toBe(
      "Tang and Qin 2019: Order dispatching",
    );
  });

  it("names an organisation that wrote it", () => {
    expect(citationTitle({ title: ["Annual report"], issued, author: [{ name: "World Health Organization" }] })).toBe(
      "World Health Organization 2019: Annual report",
    );
  });

  it("reads the year from the published date when there is no issued one", () => {
    expect(
      citationTitle({ title: ["Order dispatching"], published: { "date-parts": [[2021]] }, author: [{ family: "Tang" }] }),
    ).toBe("Tang 2021: Order dispatching");
  });

  it("leaves the year out when the record has none", () => {
    expect(citationTitle({ title: ["Order dispatching"], author: [{ family: "Tang" }, { family: "Qin" }] })).toBe(
      "Tang and Qin: Order dispatching",
    );
    expect(
      citationTitle({ title: ["Order dispatching"], issued: { "date-parts": [[null]] }, author: [{ family: "Tang" }] }),
    ).toBe("Tang: Order dispatching");
  });

  it("is just the title when the record names no author", () => {
    expect(citationTitle({ title: ["Order dispatching"], issued })).toBe("Order dispatching");
    expect(citationTitle({ title: ["Order dispatching"], issued, author: [{ given: "X." }] })).toBe("Order dispatching");
  });

  it("is just who and when when the record has no title", () => {
    expect(citationTitle({ issued, author: [{ family: "Tang" }] })).toBe("Tang 2019");
  });

  it("is empty when the record has nothing to cite", () => {
    expect(citationTitle({})).toBe("");
  });

  it("writes the title as plain words, without markup", () => {
    expect(
      citationTitle({ title: ["Growth of <i>E. coli</i> in   CO<sub>2</sub> &amp; air"], issued, author: [{ family: "Lee" }] }),
    ).toBe("Lee 2019: Growth of E. coli in CO2 & air");
  });
});
