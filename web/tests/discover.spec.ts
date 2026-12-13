import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("selection, gestures, keyboard, folders, privacy and bilingual themes", async ({
  page,
}, info) => {
  await page.goto("/");
  await page.getByText("Neu registrieren").click();
  await page
    .getByLabel("E-Mail")
    .fill("navigation" + Date.now() + "@example.invalid");
  await page.getByLabel("Passwort").fill("Only-test-navigation-68!");
  await page.getByLabel("Alter").selectOption("adult");
  await page.getByRole("checkbox").check();
  await page.getByText("Konto erstellen").click();
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Profil");
  await page.getByLabel("Wunschberuf", { exact: true }).fill("Barista");
  await page.getByLabel("Ort", { exact: true }).fill("Wien");
  await page.getByLabel("Sichtbarkeit").selectOption("anonymous");
  await click("Speichern");
  await expect(page.getByText("Gespeichert")).toBeVisible();
  await click("Suche");
  await page
    .getByRole("button", { name: /Motion Designer.*Kern Studio/ })
    .click();
  const card = page.getByRole("article");
  const current = page.getByRole("heading", { level: 2 });
  await expect(current).toHaveText("Motion Designer");
  await click("Schließen");
  await click("Folgen");
  await expect(page.getByRole("button", { name: "Folgen" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(current).toHaveText("Motion Designer");
  await card.focus();
  await page.keyboard.press("ArrowUp");
  await expect(current).not.toHaveText("Motion Designer");
  const drag = async (x: number, y: number) => {
    const rect = (await card.boundingBox())!;
    const cx = rect.x + rect.width * 0.42,
      cy = rect.y + rect.height * 0.4;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + x, cy + y, { steps: 6 });
    await page.mouse.up();
  };
  await drag(0, -120);
  await expect(current).toHaveText("Motion Designer");
  // Verify a complete gesture is consumed exactly once, including at the end.
  const ordered: { title: string }[] = await (
    await page.request.get("/api/jobs/")
  ).json();
  const selectedIndex = ordered.findIndex((j) => j.title === "Motion Designer");
  expect(selectedIndex).toBeGreaterThan(0);
  for (let i = selectedIndex + 1; i < ordered.length; i++) {
    await drag(0, -120);
    await expect(current).toHaveText(ordered[i].title);
  }
  await drag(0, -120);
  await expect(current).toHaveText(ordered[ordered.length - 1].title);
  for (let i = ordered.length - 2; i >= selectedIndex; i--) {
    await drag(0, 120);
    await expect(current).toHaveText(ordered[i].title);
  }
  await drag(125, 115);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await drag(130, 0);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("Anonym bewerben")).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await click("Details");
  await page.getByLabel("In Ordner speichern").fill("Studio");
  await click("Ordner speichern");
  await click("Schließen");
  await expect(page.getByRole("button", { name: "Merken" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await click("Merkliste");
  await page.getByLabel("Ordner", { exact: true }).selectOption("Studio");
  await expect(current).toHaveText("Motion Designer");
  await click("Für dich");
  await expect(current).toHaveText("Barista");
  if (await page.locator("video:visible").count())
    await expect(
      page.getByRole("button", { name: "Pause", exact: true }),
    ).toBeVisible();
  await page.screenshot({ path: info.outputPath("feed-de.png") });
  await click("Profil");
  await click("EN");
  await click("Theme");
  await click("Discover");
  await expect(current).toHaveText("Barista");
  await page.setViewportSize({ width: 320, height: 640 });
  await expect(
    page.getByRole("button", { name: "Apply", exact: true }),
  ).toBeInViewport();
  await page.screenshot({ path: info.outputPath("feed-small.png") });
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(
    scan.violations
      .filter((v) => ["serious", "critical"].includes(v.impact || ""))
      .map((v) => v.id),
  ).toEqual([]);
  await page.setViewportSize({ width: 1350, height: 880 });
  await page.screenshot({ path: info.outputPath("feed-light.png") });
  await click("Search");
  await page.screenshot({ path: info.outputPath("search.png") });
  await page.reload();
  await expect(page.getByText("Discover", { exact: true })).toBeVisible();
  const rows = await (await page.request.get("/api/jobs/")).json();
  const selected = rows.find(
    (job: { title: string }) => job.title === "Motion Designer",
  );
  await page.goto("/#job=" + selected.id);
  await expect(current).toHaveText("Motion Designer");
  await expect(
    page.getByRole("button", { name: "Close", exact: true }),
  ).toBeVisible();
});
