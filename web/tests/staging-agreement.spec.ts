import { expect, test } from "@playwright/test";

test("staging serves the delivered agreement PDF to the synthetic candidate", async ({ request }) => {
  test.skip(process.env.VJ_LIVE_AGREEMENT_CHECK !== "1", "Requires public staging");
  const origin = "https://videojob.smarbiz.sbs";
  async function post(path: string, data = {}) {
    const csrf = await (await request.get(origin + "/api/csrf/")).json();
    return request.post(origin + "/api/" + path, {
      data, headers: { Origin: origin, "X-CSRFToken": csrf.csrf },
    });
  }

  expect((await post("demo/", { role: "candidate" })).status()).toBe(200);
  const jobs = await (await request.get(origin + "/api/jobs/")).json();
  const job = jobs.find((item: { questions: string[] }) => item.questions.length === 0);
  expect(job).toBeTruthy();
  const application = await post("jobs/" + job.id + "/apply/", { consent: true, anonymous: false });
  expect(application.status()).toBe(201);
  const { id } = await application.json();
  expect((await post("demo/", { role: "employer" })).status()).toBe(200);
  expect((await post("applications/" + id + "/offer/")).status()).toBe(200);
  const route = "hiring/" + id + "/";
  const draft = await post(route, { action: "draft", terms: "Synthetischer Vertrag · Köln", consent: true });
  expect(draft.status()).toBe(200);
  const { reference, digest } = (await draft.json()).agreement;
  expect((await post(route, { action: "deliver", reference, digest, consent: true })).status()).toBe(200);
  expect((await post("demo/", { role: "candidate" })).status()).toBe(200);
  const pdf = await request.get(origin + "/api/" + route + "agreements/" + reference + ".pdf");
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect(pdf.headers()["cache-control"]).toBe("private, no-store");
  expect((await pdf.body()).subarray(0, 5).toString()).toBe("%PDF-");
});
