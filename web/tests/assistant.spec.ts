import { test, expect } from "@playwright/test";

test("simulated advisory provider requires consent and human review without changing the vacancy", async ({
  page,
}) => {
  const csrf = await (await page.request.get("/api/csrf/")).json();
  const response = await page.request.post("/api/auth/register/", {
    headers: { "X-CSRFToken": csrf.csrf },
    data: {
      email: "advice-" + Date.now() + "@example.invalid",
      password: "Fixture-Not-Real-127!",
      role: "candidate",
      consent: true,
      age: "adult",
    },
  });
  expect(response.ok()).toBeTruthy();
  let requests: object[] = [];
  let changes = 0;
  page.on("request", (r) => {
    if (
      r.method() !== "GET" &&
      r.url().includes("/api/jobs/") &&
      !r.url().includes("/view")
    )
      changes++;
  });
  await page.route("**/api/ai/**", (route) => {
    const url = route.request().url();
    if (url.endsWith("/options/"))
      return route.fulfill({
        json: {
          enabled: true,
          providers: ["test"],
          purposes: ["career", "moderation"],
          policy: "test-only",
          applications_per_day: 0,
          max_applications: 0,
        },
      });
    if (url.endsWith("/usage/"))
      return route.fulfill({
        json: {
          attempts: [
            {
              id: "sample",
              purpose: "moderation",
              created: "2026-01-01T10:00:00Z",
              vendor: "test",
              model: "fixture",
              state: "approved",
              input_tokens: 25,
              output_tokens: 5,
            },
          ],
        },
      });
    requests.push(route.request().postDataJSON());
    if (url.endsWith("/draft/"))
      return route.fulfill({
        json: { id: "sample", flag: true, reasons: ["Synthetic concern"] },
      });
    return route.fulfill({ status: 204 });
  });
  await page.goto("/");
  await page.getByText("Profil", { exact: true }).click();
  await page.getByText("KI-Schreibwerkstatt").click();
  await page.getByRole("combobox", { name: "Ziel" }).selectOption("moderation");
  const select = page.getByLabel(/Stelle im Feed/);
  await expect(select.locator("option").nth(1)).toBeAttached();
  await select.selectOption({ index: 1 });
  const create = page.getByRole("button", { name: "Entwurf erstellen" });
  await expect(create).toBeDisabled();
  await page.getByLabel(/Ich erlaube die einmalige/).check();
  await create.click();
  await expect(page.getByText("Prüfhinweis", { exact: true })).toBeVisible();
  expect(requests).toEqual([
    {
      purpose: "moderation",
      excerpt: "",
      consent: true,
      policy: "test-only",
      locale: "de",
      job: expect.any(Number),
    },
  ]);
  await page.getByRole("button", { name: "Als geprüft markieren" }).click();
  await expect(page.getByLabel("Geprüfte Fassung")).toHaveValue(
    "Synthetic concern",
  );
  expect(requests[1]).toEqual({ decision: "approved" });
  await page.getByText("Meine letzten KI-Anfragen").click();
  await expect(page.getByText(/30 Tokens/)).toBeVisible();
  expect(changes).toBe(0);
});
