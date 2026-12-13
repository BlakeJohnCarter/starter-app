/**
 * One workspace's data never shows up in, or can be changed from, another user's session. Hidden buttons are
 * a courtesy; these tests prove the session the app holds is refused by the database too (ASVS V8.4.1).
 * Record-aware policies (policies.ts) decide which member controls each user is offered.
 */
import { createUser, expect, readNote, rest, seedWorkspace, signIn, test } from "./support/world";

test.describe("tenant isolation through the UI", () => {
  test("another workspace is absent from the list and its link shows nothing", async ({ page }) => {
    const [owner, outsider] = await Promise.all([createUser("owner"), createUser("outsider")]);
    const secret = await seedWorkspace("Secret plans", [{ ...owner, role: "owner" }]);
    await seedWorkspace("My own", [{ ...outsider, role: "owner" }]);

    await signIn(page, outsider.email);
    await expect(page.getByText("My own")).toBeVisible();
    await expect(page.getByText("Secret plans")).toHaveCount(0);

    await page.goto(`/w/${secret}`);
    await expect(page.getByText("Workspace not found")).toBeVisible();
    await expect(page.getByText("Seeded note")).toHaveCount(0);
  });

  test("the app's own session cannot change another workspace's note", async ({ page }) => {
    const [owner, outsider] = await Promise.all([createUser("owner"), createUser("outsider")]);
    const secret = await seedWorkspace("Secret plans", [{ ...owner, role: "owner" }]);
    const note = await readNote(secret);

    await signIn(page, outsider.email);
    const changed = await page.evaluate(async ({ url, key, id }) => {
      const stored = Object.keys(localStorage).find((k) => /^sb-.*-auth-token$/.test(k));
      const token = stored ? (JSON.parse(localStorage.getItem(stored)!) as { access_token: string }).access_token : "";
      const res = await fetch(`${url}/notes?id=eq.${id}`, {
        method: "PATCH",
        headers: { apikey: key, Authorization: `Bearer ${token}`, "Content-Type": "application/json", Prefer: "return=representation" },
        body: JSON.stringify({ title: "Hijacked" }),
      });
      return { status: res.status, rows: (await res.json()) as unknown[], signedIn: token.length > 0 };
    }, { url: rest.url, key: rest.key, id: note.id });

    expect(changed.signedIn).toBe(true);
    expect(changed.rows).toEqual([]);
    expect((await readNote(secret)).title).toBe("Seeded note");
  });

  test("a sole owner is not offered member controls the database would refuse", async ({ page }) => {
    const [owner, viewer] = await Promise.all([createUser("owner"), createUser("viewer")]);
    const ws = await seedWorkspace("Shared", [{ ...owner, role: "owner" }, { ...viewer, role: "viewer" }]);

    await signIn(page, owner.email);
    await page.goto(`/w/${ws}`);
    const members = page.getByRole("list", { name: "Members" });
    const ownRow = members.getByRole("listitem").filter({ hasText: owner.email });
    const viewerRow = members.getByRole("listitem").filter({ hasText: viewer.email });

    await expect(viewerRow.getByRole("button", { name: "Remove" })).toBeVisible();
    await expect(viewerRow.getByLabel(`Role for ${viewer.email}`)).toBeVisible();
    await expect(ownRow.getByRole("button", { name: "Remove" })).toHaveCount(0);
    await expect(ownRow.getByLabel(`Role for ${owner.email}`)).toHaveCount(0);
  });
});
