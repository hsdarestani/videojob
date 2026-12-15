import { displayName } from "./display";
import { useEffect, useState } from "react";
import { api, Profile } from "./api";
type Props = { en: boolean };
export function SearchFields({
  en,
  publish = false,
  children, query = "", order = "for-you",
}: Props & { publish?: boolean; children?: React.ReactNode; query?: string; order?: string }) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const values = new URLSearchParams(query);
  const applied = Array.from(values).filter(([k,v])=>v && !["q","city"].includes(k)).length;
  const [salary, setSalary] = useState(!!values.get("salary"));
  const [locating, locate] = useState(false);
  const [message, notify] = useState("");
  function position(form: HTMLFormElement) {
    const fail = () => {
      locate(false);
      notify(
        t(
          "Standort nicht verfügbar. Koordinaten manuell eingeben.",
          "Location unavailable. Enter coordinates manually.",
        ),
      );
    };
    if (!navigator.geolocation) return fail();
    locate(true);
    notify("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!form.isConnected) return;
        const field = (name: string) =>
          form.elements.namedItem(name) as HTMLInputElement;
        field("lat").value = coords.latitude.toFixed(2);
        field("lon").value = coords.longitude.toFixed(2);
        field("radius").value ||= "30";
        locate(false);
        notify(
          t(
            "Gerundete Koordinaten prüfen und Suche starten.",
            "Review the rounded coordinates and start your search.",
          ),
        );
      },
      fail,
      { timeout: 10000, enableHighAccuracy: false },
    );
  }
  return (
    <details className="advanced">
      <summary>
        {t(
          publish ? "Weitere Angaben" : "Weitere Filter",
          publish ? "More details" : "More filters",
        )}
        {applied > 0 && <span> · {applied}</span>}
      </summary>
      <div className="grid">
        {children}
        {!publish && (
          <>
            <label>
              {t("Sortierung", "Order")}
              <select name="sort" defaultValue={order}>
                <option value="for-you">
                  {t("Profilabgleich", "Profile fit")}
                </option>
                <option value="latest">
                  {t(
                    "Neueste ohne Personalisierung",
                    "Newest without personalization",
                  )}
                </option>
                <option value="nearby">
                  {t(
                    "Nähe · Profilorte oder Koordinaten",
                    "Nearby · profile cities or coordinates",
                  )}
                </option>
                <option value="trending">Trending</option>
                <option value="following">{t("Gefolgt", "Following")}</option>
              </select>
            </label>
            <label>
              {t("Land", "Country")}
              <select name="country" defaultValue={values.get("country") ?? undefined}>
                <option value="">DACH</option>
                <option>DE</option>
                <option>AT</option>
                <option>CH</option>
              </select>
            </label>
            <label>
              {t("Brutto ab", "Minimum gross")}
              <input
                type="number"
                min={0}
                name="salary" defaultValue={values.get("salary") ?? undefined}
                onChange={(e) => setSalary(!!e.target.value)}
              />
            </label>
            <label>
              {t("Währung", "Currency")}
              <select name="currency" defaultValue={values.get("currency") ?? undefined} required={salary}>
                <option value="">EUR / CHF</option>
                <option>EUR</option>
                <option>CHF</option>
              </select>
            </label>
          </>
        )}
        <label>
          {t("Zeitraum", "Pay period")}
          <select name="period" defaultValue={values.get("period") ?? undefined} required={salary}>
            {!publish && <option value="">—</option>}
            <option value="year">{t("Jahr", "Year")}</option>
            <option value="month">{t("Monat", "Month")}</option>
            <option value="hour">{t("Stunde", "Hour")}</option>
          </select>
        </label>
        <label>
          {t("Branche", "Industry")}
          <input name="industry" defaultValue={values.get("industry") ?? undefined} />
        </label>
        <label>
          {t("Berufserfahrung in Jahren", "Experience in years")}
          <input
            type="number"
            name="experience" defaultValue={values.get("experience") ?? undefined}
            min="0"
            max="90"
            placeholder={t("0 für Berufseinstieg", "0 for entry level")}
          />
        </label>
        <label>
          {t("Wochenstunden", "Weekly hours")}
          <input name="hours" defaultValue={values.get("hours") ?? undefined} type="number" min="1" max="168" />
        </label>
        <label>
          Benefits
          <input name="benefit" defaultValue={values.get("benefit") ?? undefined} />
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
            <input name={key} defaultChecked={values.get(key)==="true"} type="checkbox" value="true" />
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
              <input name="q2" maxLength={200} />
            </label>
            <label>
              {t("Dritte Frage", "Third question")}
              <input name="q3" maxLength={200} />
            </label>
          </>
        )}
        {!publish && (
          <>
            <button
              type="button"
              disabled={locating}
              onClick={(e) => position(e.currentTarget.form!)}
            >
              {t("Ungefähren Standort einsetzen", "Use approximate location")}
            </button>
            <small role="status">
              {message ||
                t(
                  "Erst die Suche sendet gerundete Koordinaten an VideoJob.",
                  "Only submitting the search sends rounded coordinates to VideoJob.",
                )}
            </small>
          </>
        )}
        <label>
          {t("Breitengrad", "Latitude")}
          <input name="lat" defaultValue={values.get("lat") ?? undefined} type="number" step="any" min="-90" max="90" />
        </label>
        <label>
          {t("Längengrad", "Longitude")}
          <input name="lon" defaultValue={values.get("lon") ?? undefined} type="number" step="any" min="-180" max="180" />
        </label>
        {!publish && (
          <label>
            {t("Umkreis (km)", "Radius (km)")}
            <input name="radius" defaultValue={values.get("radius") ?? undefined} type="number" min="1" max="2000" />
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
            cities: t(
              "Weitere Arbeitsorte (mit Komma trennen)",
              "Additional cities (comma separated)",
            ),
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
export function Requests({en, refresh, open}: {
  en: boolean;
  refresh: () => void;
  open: (id:number) => void;
}) {
  type Invite = { id: number; job__title: string; job__company__name: string };
  const [rows, show] = useState<Invite[]>([]);
  const [pending, setPending] = useState<number>();
  const [failed, fail] = useState(false);
  const [revision, retry] = useState(0);
  const t = (de:string,eng:string)=>en?eng:de;
  useEffect(() => {
    let current=true;
    api<Invite[]>("requests/")
      .then(items=>{if(current)show(items)})
      .catch(()=>{if(current)fail(true)});
    return ()=>{current=false};
  }, [revision]);
  async function accept(id:number){
    if(pending)return;
    setPending(id);
    try {
      const match = await api<{id:number}>("requests/"+id+"/accept/",{consent:true});
      show(prev=>prev.filter(item=>item.id!==id));
      refresh();
      open(match.id);
    } catch { fail(true); }
    finally { setPending(undefined); }
  }
  if(failed)return <button onClick={()=>{fail(false);retry(i=>i+1);refresh()}}>
    {t("Anfragen erneut laden","Reload invitations")}
  </button>;
  return <>{rows.map(a=>(
    <article className="card invitation" key={a.id}>
      <small>{t("Einladung zum Kennenlernen","Invitation to connect")}</small>
      <h2>{displayName(a.job__title)}</h2>
      <strong>{displayName(a.job__company__name)}</strong>
      <p>{t("Neue Matches bleiben anonym, bis du dein Profil freigibst. Bereits geteilte Angaben bleiben sichtbar.","New matches stay anonymous until you share your profile. Previously shared details remain visible.")}</p>
      <button className="primary" disabled={!!pending} onClick={()=>accept(a.id)}>
        {pending===a.id?"…":t("Match annehmen","Accept match")}
      </button>
    </article>
  ))}</>;
}
