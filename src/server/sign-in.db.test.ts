import { describe, expect, it } from "vitest";
import {
  landingFromSupabaseVerify,
  latestEmailLink,
  pkceBrowserDb,
  seedPerson,
  signedOutDb,
  uniqueEmail,
} from "../../test/db/harness";
import { confirmSignIn, sendSignInLink, signOut } from "./sign-in";
import { ensureMyWorkspace } from "./workspaces";

const APP = "http://localhost:3000";

describe("signing in with a link sent by email", () => {
  it("emails a link back to the app that signs the person in", async () => {
    const email = uniqueEmail("newcomer");

    const sent = await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/" });
    const link = new URL(await latestEmailLink(email));
    const browser = signedOutDb();
    const confirmed = await confirmSignIn(browser, link.searchParams);

    expect(sent).toEqual({ ok: true });
    expect(`${link.origin}${link.pathname}`).toBe(`${APP}/auth/confirm`);
    expect(confirmed).toBe(true);
    expect(await ensureMyWorkspace(browser)).toMatchObject({ myRole: "admin" });
  });

  it("gives a newcomer's workspace the time zone of the browser they asked from", async () => {
    const email = uniqueEmail("newcomer");

    await sendSignInLink(signedOutDb(), email, {
      appOrigin: APP,
      next: "/",
      timeZone: "Pacific/Auckland",
    });
    const browser = signedOutDb();
    await confirmSignIn(browser, new URL(await latestEmailLink(email)).searchParams);

    expect(await ensureMyWorkspace(browser)).toMatchObject({ timeZone: "Pacific/Auckland" });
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
    const params = new URL(await latestEmailLink(email)).searchParams;
    await confirmSignIn(signedOutDb(), params);

    expect(await confirmSignIn(signedOutDb(), params)).toBe(false);
  });

  it("refuses a missing or made-up token", async () => {
    expect(await confirmSignIn(signedOutDb(), new URLSearchParams())).toBe(false);
    expect(await confirmSignIn(signedOutDb(), new URLSearchParams("token_hash=made-up"))).toBe(
      false,
    );
  });

  it("also signs in from a link that arrives with a one-time code", async () => {
    const email = uniqueEmail("hosted");
    const browser = pkceBrowserDb();
    await sendSignInLink(browser, email, { appOrigin: APP, next: "/b/spring" });

    const landing = await landingFromSupabaseVerify(await latestEmailLink(email));
    const confirmed = await confirmSignIn(browser, landing.searchParams);

    expect(landing.searchParams.get("next")).toBe("/b/spring");
    expect(confirmed).toBe(true);
    expect(await ensureMyWorkspace(browser)).toMatchObject({ myRole: "admin" });
  });

  it("refuses a one-time code opened in another browser or used twice", async () => {
    const email = uniqueEmail("hosted");
    const browser = pkceBrowserDb();
    await sendSignInLink(browser, email, { appOrigin: APP, next: "/" });
    const landing = await landingFromSupabaseVerify(await latestEmailLink(email));

    expect(await confirmSignIn(pkceBrowserDb(), landing.searchParams)).toBe(false);
    expect(await confirmSignIn(browser, landing.searchParams)).toBe(true);
    expect(await confirmSignIn(browser, landing.searchParams)).toBe(false);
    expect(await confirmSignIn(signedOutDb(), new URLSearchParams("code=made-up"))).toBe(false);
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
