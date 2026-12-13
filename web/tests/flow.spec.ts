import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("employer publishes and candidate applies across separate sessions", async ({
  browser,
  page,
}) => {
  const employer = await browser.newPage({
    viewport: { width: 1280, height: 840 },
  });
  await employer.goto("/");
  await employer.getByLabel("E-Mail").fill("studio@example.invalid");
  await employer.getByLabel("Passwort").fill(process.env.VJ_DEMO_PASSWORD!);
  await employer.getByText("Anmelden").click();
  const title = "Interaction Designer " + Date.now();
  await employer.getByLabel("Job", { exact: true }).fill(title);
  await employer.getByLabel("Ort", { exact: true }).fill("Berlin");
  await employer
    .getByLabel("Beschreibung")
    .fill("Prototype with the design team.");
  await employer.getByLabel("Brutto").fill("70000");
  await employer
    .getByRole("button", { name: "Veröffentlichen", exact: true })
    .click();
  await expect(employer.getByText(title, { exact: false })).toBeVisible();
  await page.goto("/");
  await page.getByText("Neu registrieren").click();
  await page
    .getByLabel("E-Mail")
    .fill("synthetic" + Date.now() + "@example.invalid");
  await page.getByLabel("Passwort").fill("Synthetic-only-248!");
  await page.getByLabel("Alter").selectOption("adult");
  await page.getByRole("checkbox").check();
  await page.getByText("Konto erstellen").click();
  await page.getByText("Profil", { exact: true }).click();
  await page.getByLabel("Wunschberuf", { exact: true }).fill("Designer");
  await page.getByLabel("Ort", { exact: true }).fill("Berlin");
  await page.getByText("Speichern", { exact: true }).click();
  await expect(page.getByText("Gespeichert")).toBeVisible();
  await page.getByText("Entdecken").click();
  await expect(page.getByText(title)).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(
    scan.violations
      .filter((x) => ["serious", "critical"].includes(x.impact || ""))
      .map((v) => v.id),
  ).toEqual([]);
  await page.getByRole("button", { name: "Merken" }).click();
  await expect(page.getByRole("button", { name: "Merken" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByText("Bewerben", { exact: true }).click();
  await page.getByText("Jetzt absenden").click();
  await expect(page.getByText("Bewerbung gesendet")).toBeVisible();
  await employer.getByText("Bewerbungen", { exact: true }).click();
  await expect(employer.getByText(title)).toBeVisible();
  await employer
    .getByRole("button", { name: "Match", exact: true })
    .first()
    .click();
  await expect(
    employer.getByText(/Kern Studio \/ Match/i).first(),
  ).toBeVisible();
  await page.reload();
  await page.getByText("Bewerbungen", { exact: true }).click();
  await expect(page.getByText(title)).toBeVisible();
  await page.getByText("Zurückziehen").click();
  await expect(page.getByText(/Zurückgezogen/)).toBeVisible();
  await employer.close();
});
