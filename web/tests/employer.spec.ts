import { test, expect } from "@playwright/test";
test("authorized recruiter uses gesture or keyboard and confirms an invitation", async ({
  page,
  browser,
}, info) => {
  const candidate = await browser.newContext();
  const csrf = await (await candidate.request.get("/api/csrf/")).json();
  const registered = await candidate.request.post("/api/auth/register/", {
    headers: { "X-CSRFToken": csrf.csrf },
    data: {
      email: "testing-" + Date.now() + "@example.invalid",
      password: "Fixture-Not-Real-127!",
      role: "candidate",
      consent: true,
      age: "adult",
    },
  });
  expect(registered.ok()).toBeTruthy();
  const token = await (await candidate.request.get("/api/csrf/")).json();
  const name = "Portfolio " + Date.now();
  expect(
    (
      await candidate.request.patch("/api/me/", {
        headers: { "X-CSRFToken": token.csrf },
        data: { profession: name, city: "Berlin", visibility: "visible" },
      })
    ).ok(),
  ).toBeTruthy();
  await page.setViewportSize({ width: 1240, height: 920 });
  await page.goto("/");
  await page.getByLabel("E-Mail").fill("studio@example.invalid");
  await page.getByLabel("Passwort").fill(process.env.VJ_DEMO_PASSWORD!);
  await page.getByText("Anmelden").click();
  await page.getByText("Talente entdecken").first().click();
  const card = page.getByRole("article", { name: "Talentprofil" });
  await expect(card).toBeVisible();
  for (let n = 0; n < 50 && (await card.innerText()).indexOf(name) < 0; n++)
    await page.getByRole("button", { name: "Weiter", exact: true }).click();
  await expect(card).toContainText(name);
  await card.press("ArrowRight");
  await page.getByRole("button", { name: "Abbrechen" }).click();
  const box = (await card.boundingBox())!;
  await page.mouse.move(box.x + 60, box.y + 55);
  await page.mouse.down();
  await page.mouse.move(box.x + 220, box.y + 56, { steps: 5 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Anfrage senden" }).click();
  await expect(card).toContainText("Anfrage gesendet");
  expect(
    (await (await candidate.request.get("/api/requests/")).json()).length,
  ).toBe(1);
  await page.screenshot({ path: info.outputPath("dashboard.png") });
  await candidate.close();
});
