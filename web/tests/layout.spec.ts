import { test, expect } from "@playwright/test";

test("navigation, wrapping and touch layouts across roles", async ({
  browser,
}) => {
  test.setTimeout(180000);
  for (const role of ["candidate", "employer"]) {
    const page = await browser.newPage({
      viewport: { width: 393, height: 844 },
      hasTouch: true,
    });
    await page.goto("/");
    const capture = async (name: string) => {
      for (const width of [320, 360, 375, 393, 430, 768, 1280]) {
        await page.setViewportSize({
          width,
          height: width === 768 ? 540 : 844,
        });
        await page.evaluate(
          () =>
            new Promise<void>((resolve) =>
              requestAnimationFrame(() =>
                requestAnimationFrame(() => resolve()),
              ),
            ),
        );
        const extra = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        expect
          .soft(extra, role + " " + name + " " + width)
          .toBeLessThanOrEqual(1);
        if (process.env.VJ_CAPTURE && [320, 1280].includes(width))
          await page.screenshot({
            path:
              process.env.VJ_CAPTURE +
              "/" +
              role +
              "-" +
              name +
              "-" +
              width +
              ".png",
          });
      }
    };
    await page.getByLabel("E-Mail", { exact: true }).first().waitFor();
    if (role === "candidate") {
      await capture("welcome");
      await page.getByText("Neu registrieren").click();
      await page.getByLabel("Alter").selectOption("adult");
      await page.getByRole("checkbox").check();
      await capture("register");
    }
    await page
      .getByLabel("E-Mail", { exact: true })
      .first()
      .fill(
        role === "candidate"
          ? "layout" + Date.now() + "@example.invalid"
          : "studio@example.invalid",
      );
    await page
      .getByLabel("Passwort", { exact: true })
      .first()
      .fill(
        role === "candidate"
          ? "Layout-only-493!"
          : process.env.VJ_DEMO_PASSWORD!,
      );
    await page
      .getByText(role === "candidate" ? "Konto erstellen" : "Anmelden", {
        exact: true,
      })
      .click();
    const nav = page.getByRole("navigation", { name: "Hauptnavigation" });
    await nav.waitFor();
    const buttons = nav.getByRole("button");
    const labels =
      role === "candidate"
        ? ["Entdecken", "Suche", "Community", "Bewerbungen", "Profil"]
        : ["Stellen", "Community", "Bewerbungen", "Firma"];
    for (const name of labels) {
      const btn = buttons.filter({ hasText: name }).first();
      await btn.click();
      await expect(btn).toHaveAttribute("aria-current", "page");
      await page.waitForTimeout(300);
      await capture(name);
      if (name === "Firma") {
        const company = page.locator("section.card").filter({has:page.getByRole("heading",{name:"Kern Studio",exact:true})});
        const edit = company.getByText("Firmenprofil bearbeiten", {exact:true});
        await edit.click();
        const about = company.getByLabel("Über uns und Firmenkultur");
        await about.fill("Designstudio in Berlin");
        await page.getByRole("button", {name:"Firmenprofil speichern"}).click();
        await expect(company.locator(".companyBio")).toHaveText("Designstudio in Berlin");
        await edit.click();
        await expect(about).toBeHidden();
      }
    }
    await page.close();
  }
});
