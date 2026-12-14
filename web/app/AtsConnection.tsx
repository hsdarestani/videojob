import { useState } from "react";
import { api } from "./api";

type Connection = { destination: string | null; endpoint?: string; token?: string };
type Sharing = { destination: string | null; connection?: string; shared: boolean };

export function AtsConnection({ company, en }: { company: number; en: boolean }) {
  const t = (de: string, english: string) => en ? english : de;
  const [data, set] = useState<Connection>();
  const [destination, edit] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const path = `companies/${company}/ats-connection/`;

  async function change(method: "GET" | "POST" | "DELETE") {
    wait(true);
    fail(false);
    try {
      set(await api<Connection>(path, method === "POST"
        ? { destination: data?.destination ?? destination.trim(), consent: true } : undefined, method));
    } catch { fail(true); }
    finally { wait(false); }
  }
  return <details onToggle={(event) => {
    if (event.currentTarget.open && !data) void change("GET");
    if (!event.currentTarget.open) set((value) => value && ({destination: value.destination}));
  }}>
    <summary>{t("Bewerbermanagement verbinden", "Connect an applicant tracking system")}</summary>
    {data && <fieldset disabled={busy}>
      <p>{t("Bewerber müssen die Weitergabe an das benannte System einzeln erlauben.",
        "Applicants must approve sharing with the named system for each application.")}</p>
      {data.destination ? <strong>{data.destination}</strong> : (
        <label>{t("Name des Zielsystems", "Destination name")}
          <input value={destination} maxLength={100} onChange={(event) => edit(event.target.value)} />
        </label>
      )}
      <div className="row">
        <button disabled={!data.destination && !destination.trim()} onClick={() => {
          if (!data.destination || window.confirm(t("Bisherigen Schlüssel ersetzen?", "Replace the existing key?"))) void change("POST");
        }}>{data.destination ? t("Schlüssel erneuern", "Rotate key") : t("Verbindung erstellen", "Create connection")}</button>
        {data.destination && <button onClick={() => {
          if (window.confirm(t("Verbindung und zugehörige Freigaben widerrufen?", "Revoke the connection and its permissions?"))) void change("DELETE");
        }}>{t("Verbindung trennen", "Disconnect")}</button>}
      </div>
      {data.token && <>
        <label>{t("Abrufadresse", "Feed URL")}<input readOnly value={data.endpoint} onFocus={(event) => event.target.select()} /></label>
        <label>{t("Zugriffsschlüssel", "Access key")}<input readOnly value={data.token} onFocus={(event) => event.target.select()} /></label>
        <small>{t("Sende den Schlüssel im Authorization-Header als Bearer-Token. Der Schlüssel wird nur jetzt angezeigt.",
          "Send the key as a bearer token in the Authorization header. The key is only shown now.")}</small>
      </>}
    </fieldset>}
    {error && <button disabled={busy} onClick={() => void change("GET")}>{t("Erneut versuchen", "Retry")}</button>}
  </details>;
}

export function AtsConsent({ application, en }: { application: number; en: boolean }) {
  const t = (de: string, english: string) => en ? english : de;
  const [data, set] = useState<Sharing>();
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  const path = `applications/${application}/ats-consent/`;

  async function change(consent?: boolean) {
    wait(true);
    fail(false);
    try {
      set(await api<Sharing>(path, consent === undefined ? undefined
        : { consent, destination: data?.destination, connection: data?.connection }));
    } catch { fail(true); }
    finally { wait(false); }
  }
  return <details onToggle={(event) => { if (event.currentTarget.open) void change(); }}>
    <summary>{t("Weitergabe an Bewerbermanagement", "Share with applicant tracking system")}</summary>
    {data?.destination && <div>
      <p>{t(
        `${data.destination} erhält deine E-Mail-Adresse, deinen Beruf, die Stelle und den Bewerbungsstatus.`,
        `${data.destination} will receive your email, profession, vacancy and application status.`,
      )}</p>
      <button disabled={busy} onClick={() => void change(!data.shared)}>
        {data.shared ? t("Freigabe widerrufen", "Revoke sharing") : t("Weitergabe erlauben", "Allow sharing")}
      </button>
    </div>}
    {data && !data.destination && <p>{t("Für diese Bewerbung ist keine Verbindung verfügbar.", "No connection is available for this application.")}</p>}
    {error && <button disabled={busy} onClick={() => void change()}>{t("Erneut versuchen", "Retry")}</button>}
  </details>;
}
