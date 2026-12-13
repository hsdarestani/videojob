import { test, expect } from "@playwright/test";

test("community referral code survives navigation; private profiles cannot join pools", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Neu registrieren").click();
  await page
    .getByLabel("E-Mail")
    .fill("community" + Date.now() + "@example.invalid");
  await page.getByLabel("Passwort").fill("Only-test-network-68!");
  await page.getByLabel("Alter").selectOption("adult");
  await page.getByRole("checkbox").check();
  await page.getByText("Konto erstellen").click();
  const click = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Community");
  await page.getByText("Talent pool", { exact: true }).click();
  await expect(
    page.getByText("Im Profil sichtbar und verfügbar werden."),
  ).toBeVisible();
  await page.getByText("Empfehlungscode", { exact: true }).click();
  await click("Code erstellen");
  const uuid = page.getByText(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  await expect(uuid).toBeVisible();
  const code = await uuid.innerText();
  await click("Profil");
  await click("Community");
  await page.getByText("Empfehlungscode", { exact: true }).click();
  await click("Code erstellen");
  await expect(uuid).toHaveText(code);
});
