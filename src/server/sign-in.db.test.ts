import { describe, expect, it } from "vitest";
import {
  landingFromSupabaseVerify,
  latestEmailCode,
  latestEmailLink,
  pkceBrowserDb,
  seedDb,
  seedPerson,
  signedOutDb,
  uniqueEmail,
} from "../../test/db/harness";
import { confirmSignIn, sendSignInLink, signInWithCode, signOut, signOutEverywhere } from "./sign-in";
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

    const landing = await landingFromSupabaseVerify(await latestEmailLink(email), "signup");
    const confirmed = await confirmSignIn(browser, landing.searchParams);

    expect(landing.searchParams.get("next")).toBe("/b/spring");
    expect(confirmed).toBe(true);
    expect(await ensureMyWorkspace(browser)).toMatchObject({ myRole: "admin" });
  });

  it("refuses a one-time code opened in another browser or used twice", async () => {
    const email = uniqueEmail("hosted");
    const browser = pkceBrowserDb();
    await sendSignInLink(browser, email, { appOrigin: APP, next: "/" });
    const landing = await landingFromSupabaseVerify(await latestEmailLink(email), "signup");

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

describe("signing in on an invite-only site", () => {
  it("tells an email with no account that the site is invite-only, and makes no account", async () => {
    const email = uniqueEmail("stranger");

    const sent = await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/", inviteOnly: true });

    expect(sent).toEqual({
      ok: false,
      reason: "CommonBoard is invite-only for now, and this email isn’t on the list yet.",
    });
    // Still no account: the same email is turned away again rather than sent a link.
    const again = await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/", inviteOnly: true });
    expect(again.ok).toBe(false);
  });

  it("emails a link to someone who already has an account", async () => {
    const person = await seedPerson();
    // Seeding signed them in with an emailed token just now; Supabase sends one a second at most.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const tab = signedOutDb();

    const sent = await sendSignInLink(tab, person.email, { appOrigin: APP, next: "/", inviteOnly: true });
    const confirmed = await confirmSignIn(signedOutDb(), new URL(await latestEmailLink(person.email)).searchParams);

    expect(sent).toEqual({ ok: true });
    expect(confirmed).toBe(true);
  });
});

describe("who gets a session", () => {
  const PASSWORD = "correct-horse-battery-staple";

  it("not someone signing up with a password: only an emailed link proves the address", async () => {
    const email = uniqueEmail("password");
    const db = signedOutDb();

    const { data } = await db.auth.signUp({ email, password: PASSWORD });

    expect(data.session).toBeNull();
    expect((await db.auth.getSession()).data.session).toBeNull();
    expect((await signedOutDb().auth.signInWithPassword({ email, password: PASSWORD })).data.session).toBeNull();
  });

  it("a brand-new person who opens their emailed link", async () => {
    const email = uniqueEmail("newcomer");
    await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/" });
    const browser = signedOutDb();

    expect(await confirmSignIn(browser, new URL(await latestEmailLink(email)).searchParams)).toBe(true);
    expect((await browser.auth.getSession()).data.session?.user.email).toBe(email);
  });

  it("never someone using a password they set on another person's address before that person signed in", async () => {
    const email = uniqueEmail("owner");
    await signedOutDb().auth.signUp({ email, password: PASSWORD });
    const unasked = await latestEmailLink(email);
    // The owner then asks for a link. Supabase sends one email a second per address.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    expect(await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/" })).toEqual({ ok: true });
    const link = await latestEmailLink(email, { not: unasked });
    expect(await confirmSignIn(signedOutDb(), new URL(link).searchParams)).toBe(true);

    const attempt = await signedOutDb().auth.signInWithPassword({ email, password: PASSWORD });

    expect(attempt.data.session).toBeNull();
  });
});

describe("signing out", () => {
  it("ends the session, so the person's workspace is out of reach", async () => {
    const mai = await seedPerson("admin");
    await ensureMyWorkspace(mai.db);

    await signOut(mai.db);

    await expect(ensureMyWorkspace(mai.db)).rejects.toThrow();
  });

  /** The same person, signed in on a second device. */
  async function onAnotherDevice(email: string) {
    const link = await seedDb().auth.admin.generateLink({ type: "magiclink", email });
    if (link.error) throw link.error;
    const device = signedOutDb();
    await device.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties.hashed_token });
    return device;
  }

  it("leaves the person's other devices signed in", async () => {
    const mai = await seedPerson("two-devices");
    const phone = await onAnotherDevice(mai.email);

    await signOut(mai.db);

    expect((await phone.auth.refreshSession()).error).toBeNull();
  });

  it("ends every session when asked to", async () => {
    const mai = await seedPerson("lost-phone");
    const phone = await onAnotherDevice(mai.email);

    await signOutEverywhere(mai.db);

    expect((await phone.auth.refreshSession()).error).not.toBeNull();
  });
});

describe("signing in with the code from the email", () => {
  const WRONG = "That code is wrong or has expired. Check it’s from the newest email, or send another.";

  it("signs a newcomer in with the code typed into the tab that asked", async () => {
    const email = uniqueEmail("newcomer");
    const tab = signedOutDb();
    await sendSignInLink(tab, email, { appOrigin: APP, next: "/", timeZone: "Europe/Lisbon" });

    const signedIn = await signInWithCode(tab, email, await latestEmailCode(email));

    expect(signedIn).toEqual({ ok: true });
    expect(await ensureMyWorkspace(tab)).toMatchObject({ myRole: "admin", timeZone: "Europe/Lisbon" });
  });

  it("signs a returning person in, with the code pasted with a space in it", async () => {
    const person = await seedPerson();
    // Seeding signed them in with an emailed token just now; Supabase sends one a second at most.
    await new Promise((resolve) => setTimeout(resolve, 1100));
    const tab = signedOutDb();
    expect(await sendSignInLink(tab, person.email, { appOrigin: APP, next: "/" })).toEqual({ ok: true });
    const code = await latestEmailCode(person.email);

    expect(await signInWithCode(tab, ` ${person.email} `, `${code.slice(0, 3)} ${code.slice(3)}`)).toEqual({
      ok: true,
    });
    expect((await tab.auth.getClaims()).data?.claims.email).toBe(person.email);
  });

  it("refuses a wrong code with a plain message, and leaves the tab signed out", async () => {
    const email = uniqueEmail("person");
    const tab = signedOutDb();
    await sendSignInLink(tab, email, { appOrigin: APP, next: "/" });
    const code = await latestEmailCode(email);
    const wrong = String((Number(code) + 1) % 1_000_000).padStart(6, "0");

    expect(await signInWithCode(tab, email, wrong)).toEqual({ ok: false, reason: WRONG });
    expect((await tab.auth.getClaims()).data).toBeNull();
  });

  it("refuses the code once the link has been used, since they are one token", async () => {
    const email = uniqueEmail("person");
    await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/" });
    const code = await latestEmailCode(email);
    await confirmSignIn(signedOutDb(), new URL(await latestEmailLink(email)).searchParams);

    expect(await signInWithCode(signedOutDb(), email, code)).toEqual({ ok: false, reason: WRONG });
  });

  it("works only once", async () => {
    const email = uniqueEmail("person");
    await sendSignInLink(signedOutDb(), email, { appOrigin: APP, next: "/" });
    const code = await latestEmailCode(email);
    await signInWithCode(signedOutDb(), email, code);

    expect(await signInWithCode(signedOutDb(), email, code)).toEqual({ ok: false, reason: WRONG });
  });

  it("asks for six digits before trying anything shorter or with letters", async () => {
    const reason = "Enter the 6-digit code from the email.";

    expect(await signInWithCode(signedOutDb(), uniqueEmail(), "12345")).toEqual({ ok: false, reason });
    expect(await signInWithCode(signedOutDb(), uniqueEmail(), "12a456")).toEqual({ ok: false, reason });
  });
});
