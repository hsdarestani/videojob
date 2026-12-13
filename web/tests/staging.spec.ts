import { test, expect } from "@playwright/test";
test("isolated staging playback and paired session", async ({ page }) => {
  test.skip(!process.env.VJ_LIVE_CHECK, "Requires public staging");
  await page.goto("https://videojob.smarbiz.sbs/");
  await page.getByText("Ich suche Arbeit").click();
  await expect(page.getByText("Bewerben", { exact: true })).toBeVisible();
  await expect
    .poll(
      () =>
        page
          .locator("video")
          .evaluate((v) => (v as HTMLVideoElement).currentTime),
      { timeout: 18000 },
    )
    .toBeGreaterThan(0.3);
  await page.getByText("Bewerben", { exact: true }).click();
  await page.getByText("Jetzt absenden").click();
  await expect(page.getByText("Bewerbung gesendet")).toBeVisible();
  await page.getByText("Profil", { exact: true }).click();
  await page.getByText("Zur Firmenansicht").click();
  await expect(page.getByText("Deine Stellen")).toBeVisible();
  await page.getByText("Bewerbungen", { exact: true }).click();
  await page.getByText("Match", { exact: true }).click();
  await expect(page.getByText(/Kern Studio \/ Match/i)).toBeVisible();
});
