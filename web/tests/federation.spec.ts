import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";

test("local synthetic identity link, consent, login and revocation", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_IDENTITY_FIXTURE !== "1" ||
      !process.env.VJ_IDENTITY_FIXTURE_KEY,
    "Requires local synthetic issuer",
  );
  const password = "Only-Demo-47834!";
  const subject = "subject-" + Date.now();
  const token = await (await page.request.get("/api/csrf/")).json();
  expect(
    (
      await page.request.post("/api/auth/register/", {
        headers: { "X-CSRFToken": token.csrf },
        data: {
          email: subject + "@example.invalid",
          password,
          role: "candidate",
          age: "adult",
          consent: true,
        },
      })
    ).ok(),
  ).toBeTruthy();
  await page.goto("/");
  await page.getByText("Profil", { exact: true }).click();
  const panel = page
    .locator("details")
    .filter({ has: page.getByText("Lokaler Identitätstest", { exact: true }) })
    .last();
  const open = () =>
    page.getByText("Lokaler Identitätstest", { exact: true }).click();
  const confirm = () => panel.getByLabel("Aktuelles Passwort").fill(password);
  const exercise = async (link: boolean) => {
    if (link) await confirm();
    await panel.getByText("Testanfrage starten").click();
    const challenge = await panel.locator("code").innerText();
    const proof = execFileSync(
      "python",
      ["../backend/manage.py", "fixture_proof", "--", "apple", subject, challenge],
      { encoding: "utf8" },
    ).trim();
    if (link) await confirm();
    await panel.getByLabel("Signierter Testnachweis").fill(proof);
    await panel
      .getByText(link ? "Verknüpfen" : "Testanmeldung", { exact: true })
      .click();
  };
  await open();
  await exercise(true);
  await expect(panel.getByText("Verknüpfung lösen")).toBeVisible();
  await panel.getByText(/Prüfung und Abzeichen/).click();
  await expect(panel.getByText(/In Prüfung/)).toBeVisible();
  await panel.getByText("Zustimmung widerrufen").click();
  await expect(panel.getByText(/Entzogen/)).toBeVisible();
  await page.getByRole("button", { name: "Abmelden" }).last().click();
  await expect(page.getByText("Willkommen zurück")).toBeVisible();
  await open();
  await exercise(false);
  await page.getByText("Profil", { exact: true }).click();
  await open();
  await confirm();
  await panel.getByText("Verknüpfung lösen").click();
  await expect(panel.getByText("Testanfrage starten")).toBeVisible();
});
