import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FLUENT_EMOJI, fluentEmojiSrc } from "./fluent-emoji";

const root = join(__dirname, "..", "..");

describe("Fluent Emoji 3D images", () => {
  it("serves every named image from the public folder", () => {
    for (const name of FLUENT_EMOJI) {
      const src = fluentEmojiSrc(name);
      expect(src).toBe(`/fluent/${name}_3d.png`);
      expect(existsSync(join(root, "public", src)), src).toBe(true);
    }
  });

  it("keeps Microsoft's MIT licence notice in the third-party notices", () => {
    const notices = readFileSync(join(root, "THIRD-PARTY-NOTICES.md"), "utf8");
    expect(notices).toContain("Fluent Emoji");
    expect(notices).toContain("Copyright (c) Microsoft Corporation.");
    expect(notices).toContain("Permission is hereby granted, free of charge");
  });
});
