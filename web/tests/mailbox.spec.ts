import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync } from "node:fs";
test("mailbox owner completes enrollment and resets password", async ({
  page,
  browser,
}) => {
  test.skip(!process.env.VJ_MAIL_TEST_DIR, "Requires isolated file mailbox");
  const dir = process.env.VJ_MAIL_TEST_DIR + "/outbox/";
  const address = "test-mailbox@example.invalid";
  const initial = "Synthetic-only-verified-263!";
  const replacement = "Synthetic-replacement-214!";
  const link = (kind: string) => {
    const prefix = "http://127.0.0.1:3000/#" + kind + "=";
    for (const file of readdirSync(dir)) {
      const line = readFileSync(dir + file, "utf8")
        .split(/\r?\n/)
        .find((x) => x.startsWith(prefix));
      if (line) return line;
    }
    throw Error("No matching local link");
  };
  await page.goto("/");
  await page.getByText("Neu registrieren").click();
  const form = page.getByRole("dialog");
  await form.getByLabel("E-Mail").fill(address);
  await form.getByText("Link anfordern").click();
  await expect(form.getByRole("status")).toBeVisible();
  await page.goto(link("verify"));

  await form.getByLabel("Neues Passwort").fill(initial);
  await form.getByLabel("Rolle").selectOption("candidate");
  await form.getByLabel("Alter").selectOption("adult");
  await form.getByRole("checkbox").check();
  await form.getByRole("button", { name: "Bestätigen" }).click();
  await expect(page.getByText("Entdecken")).toBeVisible();
  const other = await browser.newPage();
  await other.goto("/");
  await other.getByText("Passwort vergessen?").click();
  const dialog = other.getByRole("dialog");
  await dialog.getByLabel("E-Mail").fill(address);
  await dialog.getByText("Link anfordern").click();
  await expect(dialog.getByRole("status")).toBeVisible();
  await other.goto(link("reset"));

  await dialog.getByLabel("Neues Passwort").fill(replacement);
  await dialog.getByRole("button", { name: "Bestätigen" }).click();
  await expect(other.getByText(/Passwort geändert/)).toBeVisible();
  await page.reload();
  await expect(page.getByText("Anmelden", { exact: true })).toBeVisible();
  await page.getByLabel("E-Mail").fill(address);
  await page.getByLabel("Passwort", { exact: true }).fill(replacement);
  await page.getByText("Anmelden", { exact: true }).click();
  await expect(page.getByText("Entdecken")).toBeVisible();
  await other.close();
});
