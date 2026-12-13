import { test, expect, type APIRequestContext } from "@playwright/test";

test("conversation opens by link, retries a lost reply once and schedules an interview", async ({
  page,
  request,
}) => {
  test.setTimeout(80000);
  const send = async (
    client: APIRequestContext,
    path: string,
    data: object,
    method = "POST",
  ) => {
    const csrf = (await (await client.get("/api/csrf/")).json()).csrf;
    const response = await client.fetch("/api/" + path, {
      data,
      method,
      headers: { "X-CSRFToken": csrf },
    });
    expect(response.ok(), path).toBeTruthy();
    return response;
  };
  const candidate = page.request;
  await send(candidate, "auth/register/", {
    email: "conversation-" + Date.now() + "@example.invalid",
    password: "Fixture-Not-Real-127!",
    role: "candidate",
    consent: true,
    age: "adult",
  });
  await send(
    candidate,
    "me/",
    { profession: "Motion Designer", city: "Berlin" },
    "PATCH",
  );
  const jobs = await (await candidate.get("/api/jobs/")).json();
  const job = jobs.find(
    (j: { title: string }) => j.title === "Motion Designer",
  );
  const { id } = await (
    await send(candidate, "jobs/" + job.id + "/apply/", {
      consent: true,
      anonymous: false,
    })
  ).json();
  await send(request, "auth/login/", {
    email: "studio@example.invalid",
    password: process.env.VJ_DEMO_PASSWORD,
  });
  const path = "applications/" + id + "/messages/";
  await send(request, path, { kind: "note", text: "Internal assessment" });
  await send(request, path, {
    kind: "chat",
    text: "Hallo, dein Portfolio hat uns überzeugt. Hast du Zeit für ein Gespräch in Berlin?",
  });
  await page.goto("/#chat=" + id);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText(/dein Portfolio/)).toBeVisible();
  await expect(dialog.getByText("Internal assessment")).toHaveCount(0);
  const input = dialog.getByRole("textbox", { name: "Nachricht", exact: true });
  const submit = dialog.getByRole("button", { name: "Senden" });
  const body = "Sehr gerne!\nAm Vormittag passt es mir am besten.";
  await input.fill(body);
  const endpoint = "**/api/" + path;
  await page.route(endpoint, async (route) => {
    if (
      route.request().method() === "POST" &&
      route.request().postDataJSON().text === body
    ) {
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  await submit.click();
  await expect(dialog.getByRole("alert")).toBeVisible();
  await expect(input).toHaveValue(body);
  await page.unroute(endpoint);
  await submit.click();
  await expect(input).toHaveValue("");
  const replies = await (await request.get("/api/" + path)).json();
  expect(replies.filter((m: { text: string }) => m.text === body)).toHaveLength(
    1,
  );
  await send(request, path, {
    kind: "interview",
    text: "Kern Studio · Empfang im Erdgeschoss",
    meeting: "onsite",
    minutes: 30,
    starts:
      new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) +
      "T10:00:00Z",
  });
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(dialog.getByText(/Empfang im Erdgeschoss/)).toBeVisible();
  if (process.env.VJ_CAPTURE)
    await page.screenshot({ path: process.env.VJ_CAPTURE + "/interview.png" });
  await dialog.getByRole("button", { name: "Zusagen" }).click();
  await expect(
    dialog.getByText("Bestätigt", { exact: false }).first(),
  ).toBeVisible();
  expect(
    (await (await candidate.get("/api/calendar/")).json()).some(
      (b: { application_id: number }) => b.application_id === id,
    ),
  ).toBe(true);
  const action = (name:string) => dialog.getByRole("button",{name,exact:true}).click();
  await input.fill("Entwurf");
  await action("Aktionen");
  await action("Firma blockieren");
  await action("Abbrechen");
  await expect(input).toHaveValue("Entwurf");
  await action("Aktionen");
  await action("Stelle melden");
  await dialog.getByLabel("Grund für die Meldung").fill("Testmeldung aus der lokalen Prüfung");
  await action("Meldung senden");
  await expect(dialog.getByText(/Meldung wurde übermittelt/)).toBeVisible();
  await expect(input).toHaveValue("Entwurf");
});
