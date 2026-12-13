import { test, expect, type Page } from "@playwright/test";
async function switchToEmployer(page: Page) {
  const start = Date.now();
  const change = page.waitForResponse(
    (r) =>
      new URL(r.url()).pathname === "/api/demo/" &&
      r.request().method() === "POST",
    { timeout: 12000 },
  );
  await page.getByText("Zur Firmenansicht").click();
  expect((await change).status()).toBe(200);
  await expect(page.getByText("Deine Stellen")).toBeVisible({ timeout: 15000 });
  console.log("Employer dashboard ready in ms", Date.now() - start);
}
test("isolated staging playback and paired session", async ({ page }) => {
  test.skip(!process.env.VJ_LIVE_CHECK, "Requires public staging");
  await page.goto("https://videojob.smarbiz.sbs/");
  await page.getByText("Ich suche Arbeit").click();
  await expect(page.getByText("Bewerben", { exact: true })).toBeVisible();
  await expect
    .poll(
      () =>
        page
          .locator("video:visible")
          .evaluate((v) => (v as HTMLVideoElement).currentTime),
      { timeout: 18000 },
    )
    .toBeGreaterThan(0.3);
  await page.getByText("Bewerben", { exact: true }).click();
  await page.getByText("Jetzt absenden").click();
  await expect(page.getByText("Bewerbung gesendet")).toBeVisible();
  await page.getByText("Profil", { exact: true }).click();
  await switchToEmployer(page);
  await page.getByRole("button", { name: "Bewerbungen", exact: true }).click();
  const application = page.locator("section.card.application");
  await expect(application).toHaveCount(1);
  await application.getByRole("button", { name: "Match", exact: true }).click();
  await expect(application.getByText(/Kern Studio \/ Match/i)).toBeVisible();
});

test("staging privacy, requests, ATS exports and role switching", async ({
  page,
  browser,
}) => {
  test.skip(!process.env.VJ_LIVE_CHECK, "Requires public staging");
  const origin = "https://videojob.smarbiz.sbs";
  await page.goto(origin);
  await page.getByText("Ich suche Arbeit").click();
  await page.getByText("Bewerben", { exact: true }).waitFor();
  const candidate = page.request;
  const token = async () =>
    (await (await candidate.get(origin + "/api/csrf/")).json()).csrf;
  const post = async (path: string, data: object) =>
    candidate.post(origin + "/api/" + path + "/", {
      data,
      headers: { "X-CSRFToken": await token(), Origin: origin },
    });
  const jobs = await (await candidate.get(origin + "/api/jobs/")).json();
  const job = jobs[0];
  await page.getByText("Profil", { exact: true }).click();
  await page.getByLabel("Sichtbarkeit").selectOption("anonymous");
  await page.getByText("Speichern", { exact: true }).click();
  await expect(page.getByText("Gespeichert")).toBeVisible();
  await switchToEmployer(page);
  const path = "jobs/" + job.id + "/candidates";
  const cards = await (
    await candidate.get(origin + "/api/" + path + "/")
  ).json();
  expect(cards.length).toBe(1);
  expect(cards[0].profession).toBeNull();
  expect((await post(path, { alias: cards[0].alias })).status()).toBe(201);
  expect((await post("demo", { role: "candidate" })).status()).toBe(200);
  const requests = await (
    await candidate.get(origin + "/api/requests/")
  ).json();
  const accepted = await post("requests/" + requests[0].id + "/accept", {
    consent: true,
  });
  expect(accepted.status()).toBe(200);
  const id = (await accepted.json()).id;
  await post("demo", { role: "employer" });
  const data = await (
    await candidate.get(origin + "/api/applications/")
  ).json();
  expect(data[0].profile).toEqual({});
  expect(
    (
      await candidate.get(origin + "/api/applications/" + id + "/export/")
    ).status(),
  ).toBe(404);
  const other = await browser.newContext();
  const csrf = (await (await other.request.get(origin + "/api/csrf/")).json())
    .csrf;
  const second = await other.request.post(origin + "/api/demo/", {
    headers: { "X-CSRFToken": csrf, Origin: origin },
    data: { role: "employer" },
  });
  expect(second.status()).toBe(200);
  expect(
    (
      await other.request.get(
        origin + "/api/companies/" + job.company + "/analytics/",
      )
    ).status(),
  ).toBe(404);
  await other.close();
  const analytics = await (
    await candidate.get(
      origin + "/api/companies/" + job.company + "/analytics/",
    )
  ).json();
  expect(analytics[0].applications).toBe(1);
  expect((await post("demo", { role: "candidate" })).status()).toBe(200);
  const lookup = await post("privacy/companies", { q: job.organization.name });
  expect(lookup.status()).toBe(200);
  expect(await lookup.json()).toContainEqual({ id: job.company, name: job.organization.name });
  expect((await post("companies/" + job.company + "/block", { enabled: true })).status()).toBe(200);
  expect((await post("demo", { role: "employer" })).status()).toBe(200);
  const hidden = await candidate.get(origin + "/api/applications/");
  expect(hidden.status()).toBe(200);
  expect(await hidden.json()).toEqual([]);
  expect((await post("demo", { role: "candidate" })).status()).toBe(200);
  expect((await post("companies/" + job.company + "/block", { enabled: false })).status()).toBe(200);
});
