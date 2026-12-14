import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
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

test("video studio requires a new preview after template or caption changes", async ({ page }, info) => {
  const clip = info.outputPath("preview.webm");
  mkdirSync(dirname(clip), { recursive: true });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i",
    "color=c=blue:s=144x256:d=2:r=15", "-c:v", "libvpx", clip]);
  await page.goto("/");
  await page.getByLabel("E-Mail").fill("studio@example.invalid");
  await page.getByLabel("Passwort").fill(process.env.VJ_DEMO_PASSWORD!);
  await page.getByText("Anmelden", { exact: true }).click();
  await page.getByRole("navigation").getByRole("button", { name: "Firma", exact: true }).click();
  await page.getByText("Videostudio", { exact: true }).click();
  const studio = page.locator("details").filter({ has: page.getByText("Videostudio", { exact: true }) });
  await studio.locator('input[type="file"]').setInputFiles(clip);
  const preview = studio.getByRole("button", { name: "Vorschau prüfen" });
  const rights = studio.getByRole("checkbox", { name: /Ich habe die Nutzungsrechte/ });
  const save = studio.getByRole("button", { name: "Als Kopie speichern" });
  await expect(preview).toBeEnabled();
  await preview.click();
  await studio.getByLabel("Vorlage").selectOption("sun");
  await expect.poll(() => studio.locator("video").evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await expect(rights).toBeDisabled();
  await expect(save).toBeDisabled();
  await preview.click();
  await expect(rights).toBeEnabled();
  await rights.check();
  await expect(save).toBeEnabled();
  await studio.getByLabel("Titel (bei Bild erforderlich)").fill("Updated preview");
  await expect(rights).toBeDisabled();
  await expect(rights).not.toBeChecked();
  await expect(save).toBeDisabled();
});
