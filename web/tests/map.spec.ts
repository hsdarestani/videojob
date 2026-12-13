import { test, expect } from "@playwright/test";

test("nearby cities, salary and occupation map layers open the selected vacancy", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Neu registrieren").click();
  await page.getByLabel("E-Mail").fill("geo" + Date.now() + "@example.invalid");
  await page.getByLabel("Passwort").fill("Synthetic-only-399!");
  await page.getByLabel("Alter").selectOption("adult");
  await page.getByRole("checkbox").check();
  await page.getByText("Konto erstellen").click();
  const click = async (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Profil");
  await page.getByLabel("Wunschberuf", { exact: true }).fill("Barista");
  await page.getByLabel("Ort", { exact: true }).fill("Wien");
  await page.getByText("Beruf und Gehalt", { exact: true }).click();
  await page.getByLabel(/Weitere Arbeitsorte/).fill("Berlin, Zürich");
  await click("Speichern");
  await expect(page.getByText("Gespeichert")).toBeVisible();
  await click("Entdecken");
  const response = page.waitForResponse((r) =>
    r.url().includes("jobs/?mode=nearby"),
  );
  await click("In der Nähe");
  const jobs = await (await response).json();
  expect(jobs.map((j: { city: string }) => j.city)).toEqual(
    expect.arrayContaining(["Wien", "Berlin", "Zürich"]),
  );
  await click("Suche");
  await page.getByText(/Stellenkarte/).click();
  await click("Gehalt");
  await expect(
    page.getByRole("button", { name: /Markierung .*91.000/ }),
  ).toBeVisible();
  await click("Beruf");
  await page
    .getByRole("button", { name: /Markierung .*Product Designer/ })
    .click();
  await page.getByRole("button", { name: /Product Designer.*47.38/ }).click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(
    "Product Designer",
  );
  await page.context().setGeolocation({ latitude: 47.3811, longitude: 8.5422 });
  await page.context().grantPermissions(["geolocation"]);
  await click("Suche");
  await page.getByText("Weitere Filter").click();
  await click("Ungefähren Standort einsetzen");
  await expect(page.getByLabel("Breitengrad")).toHaveValue("47.38");
  await expect(page.getByLabel("Längengrad")).toHaveValue("8.54");
  await page.getByLabel("Brutto ab").fill("91000");
  await page.getByLabel("Währung").selectOption("CHF");
  await page.getByLabel("Zeitraum").selectOption("year");
  const filtered = page.waitForResponse((r) =>
    r.url().includes("salary=91000"),
  );
  await click("Suchen");
  expect(
    (await (await filtered).json()).map((j: { title: string }) => j.title),
  ).toEqual(["Product Designer"]);
  await click("Profil");
  await click("Suche");
  await page.getByText("Weitere Filter").click();
  await expect(page.getByLabel("Brutto ab")).toHaveValue("91000");
  await expect(page.getByLabel("Währung")).toHaveValue("CHF");
  await click("Zurücksetzen");
  await page.getByText("Weitere Filter").click();
  await expect(page.getByLabel("Brutto ab")).toHaveValue("");
});
