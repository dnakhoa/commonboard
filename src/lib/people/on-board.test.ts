import { describe, expect, it } from "vitest";
import { onBoard, shortNames } from "./on-board";

const person = (id: string, name: string) => ({ id, name, isMe: false });

describe("the people on a board", () => {
  it("go by their email until they give a name", () => {
    expect(onBoard({ id: "1", name: null, email: "tom@example.test", isMe: true })).toEqual({
      id: "1",
      name: "tom@example.test",
      isMe: true,
    });
  });

  it("go by their first name, unless two share it", () => {
    const names = shortNames([person("1", "Tom Baxter"), person("2", "Tom Ilsley"), person("3", "Ines Duarte")]);
    expect([...names.values()]).toEqual(["Tom Baxter", "Tom Ilsley", "Ines"]);
  });

  it("keep an email whole", () => {
    expect(shortNames([person("1", "ines@example.test")]).get("1")).toBe("ines@example.test");
  });
});
