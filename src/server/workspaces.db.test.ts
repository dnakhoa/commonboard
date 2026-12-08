import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { seedPerson, seedWorkspaceMember, signedOutDb } from "../../test/db/harness";
import { ensureMyWorkspace, getWorkspace, listMyWorkspaces } from "./workspaces";

describe("first sign-in", () => {
  it("creates a workspace with the person as its admin", async () => {
    const mai = await seedPerson("admin");

    const workspace = await ensureMyWorkspace(mai.db);

    expect(workspace).toMatchObject({ name: "My workspace", myRole: "admin" });
    expect(await listMyWorkspaces(mai.db)).toEqual([workspace]);
  });

  it("reuses the same workspace on a later sign-in", async () => {
    const mai = await seedPerson("admin");
    const first = await ensureMyWorkspace(mai.db);

    const second = await ensureMyWorkspace(mai.db);

    expect(second).toEqual(first);
    expect(await listMyWorkspaces(mai.db)).toEqual([first]);
  });

  it("creates only one workspace when two sign-ins land at once", async () => {
    const mai = await seedPerson("admin");

    const [a, b] = await Promise.all([ensureMyWorkspace(mai.db), ensureMyWorkspace(mai.db)]);

    expect(a.id).toBe(b.id);
    expect(await listMyWorkspaces(mai.db)).toHaveLength(1);
  });

  it("gives someone who already belongs to a workspace that one, not a new one", async () => {
    const mai = await seedPerson("admin");
    const tom = await seedPerson("member");
    const workspace = await ensureMyWorkspace(mai.db);
    await seedWorkspaceMember(workspace.id, tom, "member");

    const toms = await ensureMyWorkspace(tom.db);

    expect(toms).toEqual({ ...workspace, myRole: "member" });
    expect(await listMyWorkspaces(tom.db)).toEqual([toms]);
  });

  it("refuses someone who has not signed in", async () => {
    await expect(ensureMyWorkspace(signedOutDb())).rejects.toThrow();
  });
});

describe("who can see a workspace", () => {
  async function adminMemberAndStranger() {
    const admin = await seedPerson("admin");
    const member = await seedPerson("member");
    const stranger = await seedPerson("stranger");
    const workspace = await ensureMyWorkspace(admin.db);
    await seedWorkspaceMember(workspace.id, member, "member");
    await ensureMyWorkspace(stranger.db);
    return { admin, member, stranger, workspace };
  }

  it("its admin and members see it, each with their own role", async () => {
    const { admin, member, workspace } = await adminMemberAndStranger();

    expect(await getWorkspace(admin.db, workspace.id)).toEqual(workspace);
    expect(await getWorkspace(member.db, workspace.id)).toEqual({
      ...workspace,
      myRole: "member",
    });
  });

  it("a stranger gets the same answer as for a workspace that doesn't exist", async () => {
    const { stranger, workspace } = await adminMemberAndStranger();

    expect(await getWorkspace(stranger.db, workspace.id)).toBeNull();
    expect(await getWorkspace(stranger.db, randomUUID())).toBeNull();
    expect((await listMyWorkspaces(stranger.db)).map((w) => w.id)).not.toContain(workspace.id);
  });

  it("a stranger can't read its rows or its people through the Data API either", async () => {
    const { stranger, workspace } = await adminMemberAndStranger();

    const workspaces = await stranger.db.from("workspaces").select("id").eq("id", workspace.id);
    const members = await stranger.db
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", workspace.id);

    expect(workspaces.data).toEqual([]);
    expect(members.data).toEqual([]);
  });

  it("someone signed out sees nothing", async () => {
    const { workspace } = await adminMemberAndStranger();
    const nobody = signedOutDb();

    expect(await nobody.from("workspaces").select("id").eq("id", workspace.id)).toMatchObject({
      data: null,
    });
  });

  it("a member can't make themselves admin or let someone else in", async () => {
    const { member, stranger, workspace } = await adminMemberAndStranger();

    const promote = await member.db
      .from("workspace_members")
      .update({ role: "admin" })
      .eq("workspace_id", workspace.id)
      .eq("user_id", member.id);
    const letIn = await member.db
      .from("workspace_members")
      .insert({ workspace_id: workspace.id, user_id: stranger.id, role: "member" });

    expect(promote.error).not.toBeNull();
    expect(letIn.error).not.toBeNull();
    expect((await getWorkspace(member.db, workspace.id))?.myRole).toBe("member");
    expect(await getWorkspace(stranger.db, workspace.id)).toBeNull();
  });
});
