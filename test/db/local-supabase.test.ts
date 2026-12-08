import { describe, expect, it } from "vitest";
import { localSupabaseFromStatus } from "./local-supabase";

const LOCAL = {
  API_URL: "http://127.0.0.1:54321",
  PUBLISHABLE_KEY: "sb_publishable_local",
  SECRET_KEY: "sb_secret_local",
  MAILPIT_URL: "http://127.0.0.1:54324",
  DB_URL: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
};

describe("the database tests only ever touch a local Supabase", () => {
  it("accepts the local stack's URLs and keys", () => {
    expect(localSupabaseFromStatus(LOCAL)).toEqual({
      url: "http://127.0.0.1:54321",
      publishableKey: "sb_publishable_local",
      secretKey: "sb_secret_local",
      mailUrl: "http://127.0.0.1:54324",
      dbUrl: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
    });
    expect(localSupabaseFromStatus({ ...LOCAL, API_URL: "http://localhost:54321" }).url).toBe(
      "http://localhost:54321",
    );
  });

  it.each([
    "https://abcdefghijklmnop.supabase.co",
    "http://127.0.0.1.example.com:54321",
    "http://localhost.example.com",
    "not a url",
    "",
  ])("refuses to run against %s", (url) => {
    expect(() => localSupabaseFromStatus({ ...LOCAL, API_URL: url })).toThrow(/local/i);
  });

  it("refuses a mail catcher that isn't local either", () => {
    expect(() =>
      localSupabaseFromStatus({ ...LOCAL, MAILPIT_URL: "https://mail.example.com" }),
    ).toThrow(/local/i);
  });

  it("refuses a database that isn't local either", () => {
    expect(() =>
      localSupabaseFromStatus({ ...LOCAL, DB_URL: "postgresql://postgres:pw@db.example.com:5432/postgres" }),
    ).toThrow(/local/i);
  });
});
