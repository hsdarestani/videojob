import { useEffect, useState } from "react";
import { api, Profile } from "./api";
type Props = { en: boolean };
export function SearchFields({
  en,
  publish = false,
}: Props & { publish?: boolean }) {
  const t = (de: string, eng: string) => (en ? eng : de);
  return (
    <details className="advanced">
      <summary>
        {t(
          publish ? "Weitere Angaben" : "Weitere Filter",
          publish ? "More details" : "More filters",
        )}
      </summary>
      <div className="grid">
        {!publish && (
          <>
            <label>
              {t("Land", "Country")}
              <select name="country">
                <option value="">DACH</option>
                <option>DE</option>
                <option>AT</option>
                <option>CH</option>
              </select>
            </label>
            <label>
              {t("Brutto ab", "Minimum gross")}
              <input type="number" min={0} name="salary" />
            </label>
            <label>
              {t("Währung", "Currency")}
              <select name="currency">
                <option value="">EUR / CHF</option>
                <option>EUR</option>
                <option>CHF</option>
              </select>
            </label>
          </>
        )}
        <label>
          {t("Zeitraum", "Pay period")}
          <select name="period">
            {!publish && <option value="">—</option>}
            <option value="year">{t("Jahr", "Year")}</option>
            <option value="month">{t("Monat", "Month")}</option>
            <option value="hour">{t("Stunde", "Hour")}</option>
          </select>
        </label>
        <label>
          {t("Branche", "Industry")}
          <input name="industry" />
        </label>
        <label>
          {t("Berufserfahrung in Jahren", "Experience in years")}
          <input
            type="number"
            name="experience"
            min="0"
            max="90"
            placeholder={t("0 für Berufseinstieg", "0 for entry level")}
          />
        </label>
        <label>
          {t("Wochenstunden", "Weekly hours")}
          <input name="hours" type="number" min="1" max="168" />
        </label>
        <label>
          Benefits
          <input name="benefit" />
        </label>
        {[
          ["shifts", t("Schichtarbeit", "Shift work")],
          ["immediate", t("Sofort verfügbar", "Immediate start")],
          ...(publish
            ? [
                ["remote", "Remote"],
                ["public_likes", t("Likes anzeigen", "Show likes")],
              ]
            : []),
        ].map(([key, title]) => (
          <label key={key}>
            <input name={key} type="checkbox" value="true" />
            {title}
          </label>
        ))}
        {publish && (
          <>
            <label>
              {t("Veröffentlichen ab", "Publish from")}
              <input name="publish" type="datetime-local" />
            </label>
            <label>
              {t("Bewerbungsfrist", "Deadline")}
              <input name="expires" type="datetime-local" />
            </label>
            <label>
              {t("Zweite Frage", "Second question")}
              <input name="q2" />
            </label>
            <label>
              {t("Dritte Frage", "Third question")}
              <input name="q3" />
            </label>
          </>
        )}
        <label>
          {t("Breitengrad", "Latitude")}
          <input name="lat" type="number" step="any" min="-90" max="90" />
        </label>
        <label>
          {t("Längengrad", "Longitude")}
          <input name="lon" type="number" step="any" min="-180" max="180" />
        </label>
        {!publish && (
          <label>
            {t("Umkreis (km)", "Radius (km)")}
            <input name="radius" type="number" min="1" max="2000" />
          </label>
        )}
      </div>
    </details>
  );
}
export function ProfileFields({ me, en }: { me: Profile; en: boolean }) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const p = me.preferences;
  return (
    <>
      <label>
        {t("Sichtbarkeit", "Visibility")}
        <select name="visibility" defaultValue={me.visibility}>
          <option value="private">{t("Privat", "Private")}</option>
          <option value="anonymous">{t("Anonym", "Anonymous")}</option>
          <option value="visible">{t("Sichtbar", "Visible")}</option>
        </select>
      </label>
      <label>
        Status
        <select name="availability" defaultValue={me.availability}>
          <option value="active">
            {t("Aktiv auf Suche", "Actively looking")}
          </option>
          <option value="open">
            {t("Offen für Angebote", "Open to offers")}
          </option>
          <option value="unavailable">
            {t("Nicht verfügbar", "Unavailable")}
          </option>
        </select>
      </label>
      <details className="advanced">
        <summary>{t("Beruf und Gehalt", "Career and salary")}</summary>
        <div className="grid">
          {Object.entries({
            first_name: t("Vorname", "First name"),
            last_name: t("Nachname", "Last name"),
            phone: t("Telefon", "Phone"),
            current: t("Aktueller Beruf", "Current role"),
            education: t("Ausbildung und Studium", "Education"),
            training: t("Berufsausbildung", "Vocational training"),
            licence: t("Führerschein", "Driving licence"),
            portfolio: "Portfolio URL",
            interests: t("Weitere Wunschberufe", "Additional interests"),
          }).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                type={k === "portfolio" ? "url" : "text"}
                name={"pref_" + k}
                defaultValue={String(p[k] ?? "")}
              />
            </label>
          ))}
          {Object.entries({
            years: t("Berufsjahre", "Years worked"),
            hours: t("Wochenstunden", "Weekly hours"),
            distance: t("Entfernung in km", "Distance in km"),
            salary: t("Brutto von", "Minimum gross"),
            maximum: t("Brutto bis", "Maximum gross"),
          }).map(([k, label]) => (
            <label key={k}>
              {label}
              <input
                name={"pref_" + k}
                type="number"
                min={0}
                defaultValue={String(p[k] ?? "")}
              />
            </label>
          ))}
          <label>
            {t("Frühester Beginn", "Earliest start")}
            <input
              type="date"
              name="pref_start"
              defaultValue={String(p.start ?? "")}
            />
          </label>
          <label>
            {t("Währung", "Currency")}
            <select
              name="pref_currency"
              defaultValue={String(p.currency || "EUR")}
            >
              <option>EUR</option>
              <option>CHF</option>
            </select>
          </label>
          <label>
            {t("Zeitraum", "Period")}
            <select
              name="pref_period"
              defaultValue={String(p.period || "year")}
            >
              <option value="year">{t("Jahr", "Year")}</option>
              <option value="month">{t("Monat", "Month")}</option>
              <option value="hour">{t("Stunde", "Hour")}</option>
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              name="pref_relocate"
              defaultChecked={!!p.relocate}
            />
            {t("Umzugsbereit", "Willing to relocate")}
          </label>
          {["DE", "AT", "CH"].map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                name={"permit_" + c}
                defaultChecked={p.permits?.includes(c)}
              />
              {t("Arbeitserlaubnis", "Work permit")} {c}
            </label>
          ))}
        </div>
      </details>
    </>
  );
}
export function Pipeline({ id, en }: { id: number; en: boolean }) {
  type Card = { alias: string; profession?: string; availability: string };
  const [cards, show] = useState<Card[]>(),
    [msg, tell] = useState("");
  const load = () =>
    api<Card[]>("jobs/" + id + "/candidates/")
      .then(show)
      .catch(() => tell("Error"));
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) load();
      }}
    >
      <summary>{en ? "Explore candidates" : "Talente entdecken"}</summary>
      {cards && !cards.length && (
        <p>{en ? "No visible candidates" : "Keine sichtbaren Profile"}</p>
      )}
      {cards?.map((c) => (
        <button
          key={c.alias}
          onClick={() =>
            api("jobs/" + id + "/candidates/", { alias: c.alias })
              .then(() => tell(en ? "Request sent" : "Anfrage gesendet"))
              .catch(() => tell("Error"))
          }
        >
          {c.profession || "Anonym"} · {en ? "Invite" : "Anfragen"}
        </button>
      ))}
      {msg}
    </details>
  );
}
export function Requests({
  en,
  refresh,
}: {
  en: boolean;
  refresh: () => void;
}) {
  type Invite = { id: number; job__title: string; job__company__name: string };
  const [rows, show] = useState<Invite[]>([]);
  useEffect(() => {
    api<Invite[]>("requests/")
      .then(show)
      .catch(() => show([]));
  }, []);
  return (
    <>
      {rows.map((a) => (
        <div className="card" key={a.id}>
          <b>
            {a.job__title} · {a.job__company__name}
          </b>
          <button
            onClick={() =>
              api("requests/" + a.id + "/accept/", { consent: true })
                .then(() => {
                  show(rows.filter((x) => x.id !== a.id));
                  refresh();
                })
                .catch(() => refresh())
            }
          >
            {en ? "Accept anonymous match" : "Anonymes Match annehmen"}
          </button>
        </div>
      ))}
    </>
  );
}
