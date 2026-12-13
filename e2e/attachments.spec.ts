import { createUser, expect, seedWorkspace, signIn, test } from "./support/world";

test("an editor attaches a file to a note and it is listed", async ({ page }) => {
  const [owner, editor] = await Promise.all([createUser("owner"), createUser("editor")]);
  const ws = await seedWorkspace("Shared", [{ ...owner, role: "owner" }, { ...editor, role: "editor" }]);

  await signIn(page, editor.email);
  await page.goto(`/w/${ws}`);
  const note = page.getByRole("article", { name: "Seeded note" });
  await note.getByLabel("Attach a file").setInputFiles({ name: "recipe.txt", mimeType: "text/plain", buffer: Buffer.from("flour") });
  await expect(note.getByRole("link", { name: "recipe.txt" })).toBeVisible();
});
