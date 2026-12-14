import { test, expect } from "@playwright/test";

test("private CV approval, profile use, privacy and revocation persist across reload", async ({
  page,
}) => {
  const csrf = await (await page.request.get("/api/csrf/")).json();
  const response = await page.request.post("/api/auth/register/", {
    headers: { "X-CSRFToken": csrf.csrf },
    data: {
      email: "version-" + Date.now() + "@example.invalid",
      password: "Fixture-Not-Real-127!",
      role: "candidate",
      consent: true,
      age: "adult",
    },
  });
  expect(response.ok()).toBeTruthy();
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto("/");
  const profile = page.getByText("Profil", { exact: true });
  await profile.click();
  const versions = page.getByText("Private Lebenslaufversionen");
  await versions.click();
  await page.getByLabel("Versionsname").fill("Design 01");
  await page.getByLabel("Lebenslauftext").fill("Figma • Wireframes");
  await page.getByText("Version anlegen").click();
  await page.getByText("Design 01").click();
  await expect(page.getByText("Ins Profil übernehmen")).toHaveCount(0);
  await page.getByText("Geprüfte Version freigeben").click();
  await page.getByText("Ins Profil übernehmen").click();
  const cv = page.locator('textarea[name="cv"]');
  await expect(cv).toHaveValue("Figma • Wireframes");
  const privacy = page.getByText("Datenschutz und Sitzungen");
  await privacy.click();
  const visits = page.getByLabel(/Profilbesuche erfassen/);
  await visits.click();
  await expect(visits).toBeChecked();
  const employerName = page.getByLabel("Arbeitgebername");
  await employerName.fill("Kern Studio");
  await page.getByRole("button", { name: "Arbeitgeber suchen" }).click();
  await page.getByRole("button", { name: "Blockieren · Kern Studio", exact: true }).click();
  const unblock = page.getByRole("button", { name: "Entsperren · Kern Studio", exact: true });
  await expect(unblock).toBeVisible();
  await page.reload();
  await profile.click();
  await expect(cv).toHaveValue("Figma • Wireframes");
  await privacy.click();
  await expect(visits).toBeChecked();
  await expect(unblock).toBeVisible();
  await unblock.click();
  await expect(unblock).toHaveCount(0);
  await versions.click();
  await page.getByText("Design 01").click();
  await page.getByText("Löschen", { exact: true }).click();
  await expect(cv).toHaveValue("");
  await expect(page.getByText("Design 01")).toHaveCount(0);

  await page.getByRole("link", { name: "Impressum", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Impressum", exact: true })).toBeVisible();
  await expect(page.getByText(/Entwurf zur Freigabe/)).toBeVisible();
  await page.getByRole("link", { name:"English", exact:true }).click();
  await expect(page.getByRole("heading", { name: "Legal notice", exact: true })).toBeVisible();
  await page.getByRole("link", { name:"Deutsch", exact:true }).click();
  await page.getByRole("link", { name: "Nutzungsbedingungen" }).click();
  await expect(page.getByRole("heading", { name: "Nutzungsbedingungen", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Datenschutz", exact: true }).click();
  await page.getByRole("link", { name:"English", exact:true }).click();
  await expect(page.getByRole("heading", { name: "Privacy Policy", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Delete your account/ })).toHaveAttribute("href", "/account-deletion#english");
  await page.getByRole("link", { name:"Delete your account" }).click();
  await expect(page.getByRole("heading", { name:"Delete your account" })).toBeVisible();

  await page.goto("/account-deletion");
  await expect(page.getByRole("heading", { name: "Delete your account" })).toBeVisible();
  await page.getByRole("link", { name: "Deutsch", exact: true }).click();
  await page.getByRole("link", { name: /Zur Kontolöschung/ }).click();
  await page.getByLabel("Aktuelles Passwort").fill("Fixture-Not-Real-127!");
  await page.getByLabel("Ich bestätige die Kontolöschung.").check();
  await page.getByRole("button", { name: "Löschung bestätigen" }).click();
  await expect(page.getByRole("button", { name: "Anmelden", exact: true })).toBeVisible();
  expect((await page.request.get("/api/me/")).status()).toBe(403);
});

test("policy and deletion links keep the selected language across phone and desktop layouts", async ({page}) => {
  for (const route of ["terms","privacy","impressum","account-deletion"]) {
    await page.goto("/"+route+"#english");
    for (const lang of ["en","de"]) {
      const article = page.getByRole("article");
      await expect(article).toHaveAttribute("lang",lang);
      for (const width of [320,360,375,393,430,768,1280]) {
        await page.setViewportSize({width,height:844});
        expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(1);
        const title = await article.locator("h1").boundingBox();
        const header = await article.locator("header").boundingBox();
        expect(title!.y).toBeGreaterThanOrEqual(header!.y+header!.height);
        if (width===320 && process.env.VJ_CAPTURE)
          await page.screenshot({path:process.env.VJ_CAPTURE+"/"+route+"-"+lang+".png"});
      }
      if (lang === "en") {
        await page.getByRole("link", {name: "Deutsch", exact: true}).press("Enter");
        await expect(page.getByRole("article")).toBeFocused();
        await expect(page.locator("html")).toHaveAttribute("lang", "de");
      }
    }
  }
});
