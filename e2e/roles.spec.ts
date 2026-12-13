/** What each role SEES. What each role may DO is proven by tests/api/permission-matrix.test.ts. */
import { createUser, expect, seedWorkspace, signIn, test } from "./support/world";

test.describe("role-aware UI", () => {
  test("viewer reads notes but gets no edit or member controls", async ({ page }) => {
    const [owner, viewer] = await Promise.all([createUser("owner"), createUser("viewer")]);
    const ws = await seedWorkspace("Shared", [{ ...owner, role: "owner" }, { ...viewer, role: "viewer" }]);

    await signIn(page, viewer.email);
    await page.goto(`/w/${ws}`);
    await expect(page.getByRole("article", { name: "Seeded note" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Add note" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
    await expect(page.getByLabel("Invite by email")).toHaveCount(0);
  });

  test("editor can edit notes but not manage members", async ({ page }) => {
    const [owner, editor] = await Promise.all([createUser("owner"), createUser("editor")]);
    const ws = await seedWorkspace("Shared", [{ ...owner, role: "owner" }, { ...editor, role: "editor" }]);

    await signIn(page, editor.email);
    await page.goto(`/w/${ws}`);
    await page.getByRole("button", { name: "Edit" }).click();
    const editForm = page.getByRole("form", { name: "Save" });
    await editForm.getByLabel("Title").fill("Edited by editor");
    await editForm.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("article", { name: "Edited by editor" })).toBeVisible();
    await expect(page.getByLabel("Invite by email")).toHaveCount(0);
  });

  test("owner invites by email and sees the pending invitation, not a new member", async ({ page }) => {
    const [owner, friend] = await Promise.all([createUser("owner"), createUser("friend")]);
    const ws = await seedWorkspace("Shared", [{ ...owner, role: "owner" }]);

    await signIn(page, owner.email);
    await page.goto(`/w/${ws}`);
    await page.getByLabel("Invite by email").fill(friend.email);
    await page.getByRole("button", { name: "Invite", exact: true }).click();
    const pending = page.getByRole("list", { name: "Pending invitations" });
    await expect(pending.getByText(friend.email)).toBeVisible();
    await expect(page.getByRole("list", { name: "Members" }).getByText(friend.email)).toHaveCount(0);
  });

  test("viewer sees attachments but cannot attach files", async ({ page }) => {
    const [owner, viewer] = await Promise.all([createUser("owner"), createUser("viewer")]);
    const ws = await seedWorkspace("Shared", [{ ...owner, role: "owner" }, { ...viewer, role: "viewer" }]);

    await signIn(page, viewer.email);
    await page.goto(`/w/${ws}`);
    await expect(page.getByRole("article", { name: "Seeded note" })).toBeVisible();
    await expect(page.getByLabel("Attach a file")).toHaveCount(0);
  });

  test("outsider gets 'not found' for a workspace they are not in", async ({ page }) => {
    const [owner, outsider] = await Promise.all([createUser("owner"), createUser("outsider")]);
    const ws = await seedWorkspace("Private", [{ ...owner, role: "owner" }]);

    await signIn(page, outsider.email);
    await page.goto(`/w/${ws}`);
    await expect(page.getByText("Workspace not found")).toBeVisible();
  });
});
