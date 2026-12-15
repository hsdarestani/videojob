import { test, expect } from "@playwright/test";

test("recruiter saves spend, reviews privately and reuses a template", async ({
  page,
  request,
}) => {
  const post = async (path: string, data: object) =>
    request.post(path, {
      headers: {
        "X-CSRFToken": (await (await request.get("/api/csrf/")).json()).csrf,
      },
      data,
    });
  const email = "team-case-" + Date.now() + "@example.invalid";
  expect(
    (
      await post("/api/auth/register/", {
        email,
        password: "Fixture-Not-Real-127!",
        role: "candidate",
        consent: true,
        age: "adult",
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await request.patch("/api/me/", {
        headers: {
          "X-CSRFToken": (await (await request.get("/api/csrf/")).json()).csrf,
        },
        data: { profession: "Designer", city: "Berlin" },
      })
    ).ok(),
  ).toBeTruthy();
  const jobs = await (await request.get("/api/jobs/")).json();
  const job = jobs.find(
    (j: { title: string }) => j.title === "Motion Designer",
  );
  const submission = await post("/api/jobs/" + job.id + "/apply/", {
    consent: true,
  });
  expect(submission.ok()).toBeTruthy();
  const id = (await submission.json()).id;

  await page.goto("/");
  await page.getByLabel("E-Mail").fill("studio@example.invalid");
  await page.getByLabel("Passwort").fill(process.env.VJ_DEMO_PASSWORD!);
  await page.getByText("Anmelden").click();
  const first = page.locator(".vacancy").first();
  await first.getByText("Kosten pro Bewerbung").click();
  await first.getByLabel(/Gesamtausgaben/).fill("12.51");
  await first.getByText("Ausgaben speichern").click();
  await expect(first.getByText("Gespeichert")).toBeVisible();

  await page.getByText("Bewerbungen", { exact: true }).click();
  await page.locator(".application").waitFor({state:"attached"});
  if (await page.locator(".appList").isVisible())
    await page.locator(`.appList button[data-application="${id}"]`).click();
  const card = page.locator("section.card").filter({ hasText: email }).last();
  await card.getByText("Teamarbeit und Vorlagen").click();
  await card.getByText("Prüfhinweise und ATS öffnen").click();
  await expect(card.getByText("Im Gespräch prüfen · designer")).toBeVisible();
  await card.getByText("Testverbindung aktivieren").click();
  const sync = card.getByText("ATS synchronisieren");
  await sync.click();
  const receipt = card.getByText(/Aktuell · Beleg #/);
  await expect(receipt).toBeVisible();
  const saved = await receipt.textContent();
  await sync.click();
  await expect(sync).toBeEnabled();
  await expect(receipt).toHaveText(saved!);
  await card.getByLabel(/Gemeinsame Einschätzung/).fill("Team only");
  await card.getByText("Version speichern").click();
  await card.getByText("Versionsverlauf").click();
  await expect(
    card.locator("article p").filter({ hasText: "Team only" }),
  ).toBeVisible();
  await card.getByText(/Nachrichtenvorlagen/).click();
  const message = card.getByLabel("Nachricht an Bewerber");
  await message.fill("Thanks for applying");
  await card.getByLabel("Name der neuen Teamvorlage").fill(email);
  await card.getByText("Als Teamvorlage speichern").click();
  await message.fill("");
  await card.getByLabel("Vorlage auswählen").selectOption({ label: email });
  await expect(message).toHaveValue("Thanks for applying");
  await card.getByText("Im Chat senden").click();
  await expect(card.getByText("Gesendet", { exact: true })).toBeVisible();
  const inbox = await request.get("/api/applications/" + id + "/messages/");
  expect(await inbox.json()).toMatchObject([{ text: "Thanks for applying" }]);
  page.once("dialog", (dialog) => dialog.dismiss());
  await card.getByRole("button", { name: "Ablehnen" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await card.getByRole("button", { name: "Ablehnen" }).click();
  await expect(card.getByText(/Kern Studio \/ Abgelehnt/)).toBeVisible();
  const events = await (await request.get("/api/notifications/")).json();
  expect(events.map((e: { status: string }) => e.status)).toEqual([
    "rejected",
    "submitted",
  ]);
});
