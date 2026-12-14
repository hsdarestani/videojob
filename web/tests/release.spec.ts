import { test, expect } from "@playwright/test";
test("staging isolation, warm playback, folder and recruiter confirmation", async ({
  page,
}) => {
  test.skip(
    !process.env.VJ_LIVE_CHECK,
    "Only after promoting the recruiter build",
  );
  test.setTimeout(90000);
  const origin = process.env.VJ_QA_LOOPBACK
    ? "http://127.0.0.1:3000"
    : "https://videojob.smarbiz.sbs";
  await page.goto(origin);
  const options = await page.request.get(origin + "/api/identity/options/");
  expect(await options.json()).toMatchObject({
    email_links: false,
    local_signup: false,
  });
  await page.getByText("Ich suche Arbeit").click();
  const active = page.locator("video:visible");
  await expect
    .poll(() => active.evaluate((v) => (v as HTMLVideoElement).currentTime), {
      timeout: 18000,
    })
    .toBeGreaterThan(0.3);
  await expect
    .poll(
      () =>
        page
          .locator("video[hidden]")
          .evaluate((v) => (v as HTMLVideoElement).buffered.length),
      { timeout: 18000 },
    )
    .toBeGreaterThan(0);
  await expect(page.locator("video[hidden]")).toHaveJSProperty("paused", true);
  await page.getByRole("button", { name: "Nächste Stelle" }).click();
  await expect(
    page.getByRole("heading", { name: "Product Designer" }),
  ).toBeVisible();
  await expect
    .poll(() => active.evaluate((v) => (v as HTMLVideoElement).currentTime), {
      timeout: 18000,
    })
    .toBeGreaterThan(0.3);
  await page.getByRole("button", { name: "Details" }).click();
  await page.getByLabel("In Ordner speichern").fill("QA");
  await page.getByLabel("Ordner speichern", { exact: true }).click();
  await page.getByRole("button", { name: "Schließen", exact: true }).click();
  await expect(page.getByRole("button", { name: "Merken" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByText("Merkliste").click();
  await page.getByLabel("Ordner", { exact: true }).selectOption("QA");
  await expect(
    page.getByRole("heading", { name: "Product Designer" }),
  ).toBeVisible();
  await page.getByText("Profil", { exact: true }).click();
  await page.getByLabel("Sichtbarkeit").selectOption("anonymous");
  await page.getByText("Speichern", { exact: true }).click();
  await expect(page.getByText("Gespeichert")).toBeVisible();
  await page.getByText("Zur Firmenansicht").click();
  await page.getByText("Talente entdecken").first().click({ timeout: 15000 });
  const card = page.getByRole("article", { name: "Talentprofil" });
  await expect(card).toContainText("Anonymes Profil");
  await expect(card).not.toContainText("Berlin");
  await card.press("ArrowRight");
  await page.getByRole("button", { name: "Anfrage senden" }).click();
  await expect(card).toContainText("Anfrage gesendet");
});
