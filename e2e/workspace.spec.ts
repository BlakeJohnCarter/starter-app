import { expect, PASSWORD, test } from "./support/world";

test("a new user signs up, creates a workspace and adds a note", async ({ page }) => {
  const email = `new-${crypto.randomUUID().slice(0, 8)}@test.local`;
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "No account? Create one" }).click();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  await page.getByLabel("New workspace").fill("Family recipes");
  await page.getByRole("button", { name: "Create" }).click();
  await expect(page.getByRole("heading", { name: "Family recipes" })).toBeVisible();

  const addForm = page.getByRole("form", { name: "Add note" });
  await addForm.getByLabel("Title").fill("Grandma's scones");
  await addForm.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByRole("article", { name: "Grandma's scones" })).toBeVisible();
});
