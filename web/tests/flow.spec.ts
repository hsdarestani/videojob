import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("employer publishes and candidate applies across separate sessions", async ({
  browser,
  page,
}) => {
  const employer = await browser.newPage({
    viewport: { width: 1280, height: 840 },
  });
  await employer.goto("/");
  await employer.getByLabel("E-Mail").fill("studio@example.invalid");
  await employer.getByLabel("Passwort").fill(process.env.VJ_DEMO_PASSWORD!);
  await employer.getByText("Anmelden").click();
  const title = "Interaction Designer " + Date.now();
  await employer.getByLabel("Job", { exact: true }).fill(title);
  await employer.getByLabel("Ort", { exact: true }).fill("Berlin");
  await employer
    .getByLabel("Beschreibung", { exact: true })
    .fill("Prototype with the design team.");
  await employer.getByLabel("Brutto").fill("70000");
  const question = "Which design tool do you use?";
  const answer = "Figma and Penpot";
  await employer.getByLabel("Frage (optional)", { exact: true }).fill(question);
  await employer
    .getByRole("button", { name: "Veröffentlichen", exact: true })
    .click();
  await expect(employer.getByText(title, { exact: false })).toBeVisible();
  const vacancy = employer.locator(".vacancy").filter({ hasText: title });
  await vacancy.getByText("Schichten", { exact: true }).click();
  const shiftDay = new Date(Date.now() + 3 * 86400000)
    .toISOString()
    .slice(0, 10);
  await vacancy.getByLabel("Schichtbeginn").fill(shiftDay + "T12:00");
  await vacancy.getByLabel("Schichtende").fill(shiftDay + "T14:00");
  await vacancy.getByLabel("Direkte Buchung").uncheck();
  await vacancy.getByRole("button", { name: "Schicht erstellen" }).click();
  await expect(vacancy.getByText(/0\/1 · Mit Bewerbung/)).toBeVisible();
  await page.goto("/");
  await page.getByText("Neu registrieren").click();
  await page
    .getByLabel("E-Mail")
    .fill("synthetic" + Date.now() + "@example.invalid");
  await page.getByLabel("Passwort").fill("Synthetic-only-248!");
  await page.getByLabel("Alter").selectOption("adult");
  await page.getByRole("checkbox").check();
  await page.getByText("Konto erstellen").click();
  await page.getByText("Profil", { exact: true }).click();
  await page.getByLabel("Wunschberuf", { exact: true }).fill("Designer");
  await page.getByLabel("Ort", { exact: true }).fill("Berlin");
  await page.getByText("Speichern", { exact: true }).click();
  await expect(page.getByText("Gespeichert")).toBeVisible();
  await page.getByText("Entdecken").click();
  await expect(page.getByText(title)).toBeVisible();
  const scan = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  expect(
    scan.violations
      .filter((x) => ["serious", "critical"].includes(x.impact || ""))
      .map((v) => v.id),
  ).toEqual([]);
  await page.getByRole("button", { name: "Merken" }).click();
  await expect(page.getByRole("button", { name: "Merken" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  let submissions = 0;
  page.on("request", (request) => {
    if (
      request.method() === "POST" &&
      /\/api\/jobs\/\d+\/apply\/$/.test(request.url())
    )
      submissions++;
  });
  const reel = page.getByRole("article", { name: "Stellenfeed" });
  const bounds = await reel.boundingBox();
  if (!bounds) throw new Error("The job reel is not visible");
  await page.mouse.move(
    bounds.x + bounds.width * 0.22,
    bounds.y + bounds.height * 0.28,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width * 0.7,
    bounds.y + bounds.height * 0.28,
    { steps: 6 },
  );
  await page.mouse.up();
  await page.getByLabel(question, { exact: true }).fill(answer);
  expect(submissions).toBe(0);
  await page.getByText("Jetzt absenden").click();
  await expect(page.getByText("Bewerbung gesendet")).toBeVisible();
  expect(submissions).toBe(1);
  await page.getByText("Bewerbungen", { exact: true }).click();
  await expect(page.getByText(title)).toBeVisible();
  const candidateCard = page.locator("section.card").filter({ hasText: title });
  await candidateCard.getByText("Schichten", { exact: true }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await candidateCard
    .getByRole("button", { name: "Anfragen", exact: true })
    .click();
  await expect(
    candidateCard.getByText("Ausstehend", { exact: true }),
  ).toBeVisible();
  await vacancy.getByRole("button", { name: "Anfragen anzeigen" }).click();
  employer.once("dialog", (dialog) => dialog.accept());
  await vacancy
    .getByRole("button", { name: "Bestätigen", exact: true })
    .click();
  await expect(vacancy.getByText(/1\/1 · Mit Bewerbung/)).toBeVisible();
  await candidateCard
    .getByRole("button", { name: "Schichten aktualisieren" })
    .click();
  await expect(
    candidateCard.getByText("Bestätigt", { exact: true }),
  ).toBeVisible();
  await page.getByText("Termine und Mitteilungen",{exact:true}).click();
  await page.getByText("Meine Schichten",{exact:true}).click();
  const booking = page.locator(".myShift").filter({hasText:title});
  await expect(booking.getByText("Bestätigt",{exact:true})).toBeVisible();
  if(process.env.VJ_CAPTURE){
    await booking.scrollIntoViewIfNeeded();
    await page.screenshot({path:process.env.VJ_CAPTURE+"/booking.png"});
  }
  page.once("dialog", (dialog) => dialog.accept());
  await booking
    .getByRole("button", { name: "Stornieren", exact: true })
    .click();
  await expect(page.getByText("Keine bevorstehenden Schichten")).toBeVisible();
  await page.getByText("Termine und Mitteilungen",{exact:true}).click();
  await candidateCard.getByRole("button",{name:"Schichten aktualisieren"}).click();
  await expect(candidateCard.getByText(/0\/1 · Mit Bewerbung/)).toBeVisible();
  await page.getByRole("button", { name: "Chat", exact: true }).click();
  await expect(
    page.getByRole("dialog").getByRole("textbox", { name: "Nachricht" }),
  ).toBeVisible();
  await page.context().setOffline(true);
  await employer.getByText("Bewerbungen", { exact: true }).click();
  await employer.locator(".application").waitFor({state:"attached"});
  if (await employer.locator(".appList").isVisible())
    await employer.locator(".appList button").filter({hasText:title}).click();
  await expect(employer.getByRole("heading",{name:title,exact:true})).toBeVisible();
  const responseCard = employer
    .locator("section.card")
    .filter({ hasText: title });
  await expect(responseCard.getByText(question, { exact: true })).toBeVisible();
  await expect(responseCard.getByText(answer, { exact: true })).toBeVisible();
  await employer
    .getByRole("button", { name: "Match", exact: true })
    .first()
    .click();
  await expect(
    employer.getByText(/Kern Studio \/ Match/i).first(),
  ).toBeVisible();
  const card = employer.locator("section.card").filter({ hasText: title });
  await card.getByRole("button", { name: "Chat", exact: true }).click();
  await employer
    .getByLabel("Nachricht", { exact: true })
    .fill("Synthetic invitation");
  await employer.getByRole("button", { name: "Senden", exact: true }).click();
  await expect(
    employer.getByText("Synthetic invitation", { exact: true }),
  ).toBeVisible();
  await page.context().setOffline(false);
  await expect(page.getByText(/Kern Studio \/ Match/i)).toBeVisible({
    timeout: 10000,
  });
  await expect(
    page.getByText("Synthetic invitation", { exact: true }),
  ).toBeVisible();
  for (const width of [320, 360, 375, 393, 430, 768, 1280]) {
    await page.setViewportSize({ width, height: 800 });
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    expect(
      await dialog.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(1);
    if (process.env.VJ_CAPTURE)
      await page.screenshot({
        path: process.env.VJ_CAPTURE + "/chat-" + width + ".png",
      });
  }
  if (process.env.VJ_CAPTURE)
    await employer.screenshot({
      path: process.env.VJ_CAPTURE + "/employer.png",
    });
  await page
    .getByLabel("Nachricht", { exact: true })
    .fill("Synthetic response");
  await page.getByRole("button", { name: "Senden", exact: true }).click();
  await expect(
    page.getByText("Synthetic response", { exact: true }),
  ).toBeVisible();
  await employer.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(
    employer.getByText("Synthetic response", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Zurück", exact: true })
    .click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("Zurückziehen").click();
  await expect(
    page.getByText("Kern Studio / Zurückgezogen", { exact: true }),
  ).toBeVisible();
  await page.getByText("Verlauf", { exact: true }).click();
  await expect(page.locator(".journey li")).toHaveText([
    /Eingegangen/,
    /Match/,
    /Zurückgezogen/,
  ]);
  await employer.close();
});
