import { describe, expect, it } from "vitest";
import { latestEmailLink, seedPerson, signedOutDb, uniqueEmail } from "../../test/db/harness";
import { confirmSignIn, sendSignInLink, signOut } from "./sign-in";
import { ensureMyWorkspace } from "./workspaces";

const APP = "http://localhost:3000";

describe("signing in with a link sent by email", () => {
  it("emails a link back to the app that signs the person in", async () => {
    const email = uniqueEmail("newcomer");

    const sent = await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/" });
    const link = new URL(await latestEmailLink(email));
    const browser = signedOutDb();
    const confirmed = await confirmSignIn(browser, link.searchParams.get("token_hash"));

    expect(sent).toEqual({ ok: true });
    expect(`${link.origin}${link.pathname}`).toBe(`${APP}/auth/confirm`);
    expect(confirmed).toBe(true);
    expect(await ensureMyWorkspace(browser)).toMatchObject({ myRole: "admin" });
  });

  it("brings the person back to the page they were trying to open", async () => {
    const email = uniqueEmail("returning");

    await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/b/spring?view=list" });
    const link = new URL(await latestEmailLink(email));

    expect(link.searchParams.get("next")).toBe("/b/spring?view=list");
  });

  it("works only once", async () => {
    const email = uniqueEmail("person");
    await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/" });
    const tokenHash = new URL(await latestEmailLink(email)).searchParams.get("token_hash");
    await confirmSignIn(signedOutDb(), tokenHash);

    expect(await confirmSignIn(signedOutDb(), tokenHash)).toBe(false);
  });

  it("refuses a missing or made-up token", async () => {
    expect(await confirmSignIn(signedOutDb(), null)).toBe(false);
    expect(await confirmSignIn(signedOutDb(), "not-a-real-token")).toBe(false);
  });

  it("says so when the address isn't an email address", async () => {
    const sent = await sendSignInLink(signedOutDb(), "not an email", { appOrigin: APP, next: "/" });

    expect(sent).toEqual({ ok: false, reason: "Enter a valid email address." });
  });
});

describe("signing out", () => {
  it("ends the session, so the person's workspace is out of reach", async () => {
    const mai = await seedPerson("admin");
    await ensureMyWorkspace(mai.db);

    await signOut(mai.db);

    await expect(ensureMyWorkspace(mai.db)).rejects.toThrow();
  });
});
