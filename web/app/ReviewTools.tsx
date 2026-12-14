import { useState, useEffect } from "react";
import { api, Application } from "./api";

type Result = {
  available: boolean;
  fixture?: boolean;
  terms: string[];
  owner: boolean;
  connected: boolean;
  current: boolean;
  receipt: number | null;
};

export function ReviewTools({
  application,
  en,
}: {
  application: Application;
  en: boolean;
}) {
  const [data, set] = useState<Result>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const t = (de: string, eng: string) => (en ? eng : de);
  const path = "applications/" + application.id + "/review-tools/";
  async function load(action: "connect" | "sync" | "read") {
    wait(true);
    fail(false);
    try {
      if (action === "connect")
        await api("companies/" + application.company_id + "/ats/", { action });
      set(
        await api<Result>(
          path,
          action === "sync" ? { confirm: true } : undefined,
        ),
      );
    } catch {
      set(undefined);
      fail(true);
    } finally {
      wait(false);
    }
  }
  if (!data)
    return (
      <>
        {error && (
          <p role="alert">
            {t(
              "Zugriff prüfen und erneut versuchen.",
              "Check access and retry.",
            )}
          </p>
        )}
        <button disabled={busy} onClick={() => load("read")}>
          {t("Prüfhinweise und ATS öffnen", "Open review suggestions and ATS")}
        </button>
      </>
    );
  if (!data.available)
    return (
      <p>{t("Nur im Testmodus verfügbar", "Available in test mode only")}</p>
    );
  return (
    <fieldset disabled={busy}>
      <legend>{data.fixture ? t("Lokaler Abgleich · Test", "Local matching · Test") : t("Lokale Empfehlung", "Local recommendation")}</legend>
      <p>
        {data.terms.length
          ? t("Im Gespräch prüfen", "Explore in interview") +
            " · " +
            data.terms.join(", ")
          : t(
              "Keine gemeinsamen Fachbegriffe gefunden",
              "No shared specialist terms found",
            )}
      </p>
      <small>
        {t(
          "Beruf und Fähigkeiten aus der Bewerbung mit der Anzeige verglichen. Bitte selbst entscheiden.",
          "Compared the submitted profession and skills with the vacancy. Review independently.",
        )}
      </small>
      {data.owner && data.fixture && (
        <>
          <p>
            {t(
              "ATS Test für das gesamte Unternehmen. Nur interne Kennungen und Bewerbungsstatus. Keine externe Übertragung.",
              "Company-wide ATS test. Internal references and status only. No external transfer.",
            )}
          </p>
          {!data.connected ? (
            <button onClick={() => load("connect")}>
              {t("Testverbindung aktivieren", "Enable test connection")}
            </button>
          ) : (
            <button onClick={() => load("sync")}>
              {t("ATS synchronisieren", "Sync ATS")}
            </button>
          )}
          {data.receipt && (
            <p role="status">
              {data.current
                ? t("Aktuell", "Current")
                : t("Status geändert", "Status changed")}{" "}
              · {t("Beleg", "Receipt")} #{data.receipt}
            </p>
          )}
        </>
      )}
    </fieldset>
  );
}

export function Disconnect({ company, en }: { company: number; en: boolean }) {
  const [active, set] = useState(false);
  const [error, fail] = useState(false);
  const [busy, wait] = useState(false);
  const path = "companies/" + company + "/ats/";
  useEffect(() => {
    let live = true;
    api<{ connected: boolean }>(path)
      .then((r) => live && set(r.connected))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [path]);
  if (!active) return null;
  return (
    <details>
      <summary>{en ? "ATS test connection" : "ATS Testverbindung"}</summary>
      <button
        disabled={busy}
        onClick={async () => {
          wait(true);
          try {
            await api(path, { action: "disconnect" });
            set(false);
          } catch {
            fail(true);
          } finally {
            wait(false);
          }
        }}
      >
        {en
          ? "Disconnect and delete company test records"
          : "Trennen und Testdaten des Unternehmens löschen"}
      </button>
      {error && <p role="alert">{en ? "Check access" : "Zugriff prüfen"}</p>}
    </details>
  );
}
