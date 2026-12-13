import { createUser, expect, seedInvitation, seedWorkspace, signIn, test } from "./support/world";

test("an invitee opens the emailed link, sees the workspace name and joins", async ({ page }) => {
  const [owner, invitee] = await Promise.all([createUser("owner"), createUser("invitee")]);
  const ws = await seedWorkspace("Family recipes", [{ ...owner, role: "owner" }]);
  const invite = await seedInvitation(ws, invitee.email, owner.id, "editor");

  await signIn(page, invitee.email);
  await page.goto(`/invite/${invite.id}#token=${invite.token}`);
  await expect(page.getByText("Family recipes")).toBeVisible();
  await page.getByRole("button", { name: "Join workspace" }).click();
  await expect(page.getByRole("heading", { name: "Family recipes" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add note" })).toBeVisible();
});

test("a link with a bad token shows that the invitation is not valid", async ({ page }) => {
  const [owner, invitee] = await Promise.all([createUser("owner"), createUser("invitee")]);
  const ws = await seedWorkspace("Private", [{ ...owner, role: "owner" }]);
  const invite = await seedInvitation(ws, invitee.email, owner.id);

  await signIn(page, invitee.email);
  await page.goto(`/invite/${invite.id}#token=${"x".repeat(64)}`);
  await expect(page.getByText("This invitation is not valid")).toBeVisible();
});
