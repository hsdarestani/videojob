import { displayName } from "./display";
import { Shifts } from "./Shifts";
import { Disconnect } from "./ReviewTools";
import { Spend } from "./ATS";
import { useEffect, useRef, useState } from "react";
import { api, Job, Company } from "./api";
import {
  ArrowLeft,
  ArrowRight,
  UserRoundCheck,
  Send,
  ShieldCheck,
} from "lucide-react";
type Card = {
  alias: string;
  verified_fixture?: boolean;
  profession: string | null;
  city: string | null;
  availability: string;
  requested: boolean;
  recommendation?: string[];
};
type Metrics = {
  id: number;
  unique_views: number;
  video_viewers: number;
  applications: number;
};

function Discovery({ job, en }: { job: Job; en: boolean }) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [rows, set] = useState<Card[]>([]),
    [index, move] = useState(0),
    [offset, page] = useState(0),
    [state, update] = useState(""),
    [picked, pick] = useState(false),
    [expanded, expand] = useState(false);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  const url = "jobs/" + job.id + "/candidates/?offset=" + offset;
  const card = rows[index];
  useEffect(() => {
    let active = true;
    set([]);
    pick(false);
    move(0);
    if (!expanded) return;
    update("loading");
    api<Card[]>(url)
      .then((items) => {
        if (active) {
          set(items);
          update("");
        }
      })
      .catch(() => {
        if (active) update("error");
      });
    return () => {
      active = false;
    };
  }, [url, expanded]);
  function step(n: number) {
    pick(false);
    move((i) => Math.max(0, Math.min(rows.length - 1, i + n)));
  }
  function select() {
    if (card && !card.requested && state === "") pick(true);
  }
  async function invite() {
    if (!picked || state !== "" || card.requested) return;
    update("busy");
    try {
      await api(url, { alias: card.alias });
      set(
        rows.map((c) =>
          c.alias === card.alias ? { ...c, requested: true } : c,
        ),
      );
      update("");
      pick(false);
    } catch {
      set([]);
      pick(false);
      update("error");
    }
  }
  return (
    <details className="talent" onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>{t("Talente entdecken", "Explore candidates")}</summary>
      {state === "error" ? (
        <p role="alert">
          {t(
            "Profile nicht mehr verfügbar. Erneut öffnen.",
            "Profiles unavailable. Reopen to refresh.",
          )}
        </p>
      ) : state === "loading" ? (
        <p role="status">{t("Profile laden…", "Loading profiles…")}</p>
      ) : card ? (
        <>
          <article
            className="candidate"
            aria-live="polite"
            tabIndex={0}
            aria-label={t("Talentprofil", "Candidate profile")}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft") step(1);
              if (e.key === "ArrowRight") select();
              if (e.key === "Escape") pick(false);
            }}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0 || state !== "" || picked)
                return;
              drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerCancel={() => (drag.current = null)}
            onPointerUp={(e) => {
              const origin = drag.current;
              drag.current = null;
              if (origin?.id !== e.pointerId) return;
              const x = e.clientX - origin.x,
                y = e.clientY - origin.y;
              if (Math.abs(x) > Math.max(55, Math.abs(y) * 1.3))
                x > 0 ? select() : step(1);
            }}
          >
            <small>
              {offset + index + 1} ·{" "}
              {card.availability === "open"
                ? t("Offen für Angebote", "Open to offers")
                : t("Aktiv auf Suche", "Actively looking")}
            </small>
            <h3>
              {card.profession === null
                ? t("Anonymes Profil", "Anonymous profile")
                : card.profession ||
                  t("Beruf nicht angegeben", "Profession not specified")}
            </h3>
            {card.city && <p>{card.city}</p>}
            {!!card.recommendation?.length && <p><strong>{t("Passende Berufsbegriffe","Relevant occupation terms")}</strong> · {card.recommendation.join(", ")} <small>{t("Empfehlung, keine Auswahlentscheidung.","Suggestion, not a selection decision.")}</small></p>}
            {card.verified_fixture && <b>{t("Testidentität bestätigt", "Test identity verified")}</b>}
            {card.requested && (
              <b role="status">
                <UserRoundCheck size={18} />{" "}
                {t("Anfrage gesendet", "Request sent")}
              </b>
            )}
          </article>
          {picked ? (
            <div className="row">
              <p>
                {t("Anfrage senden für", "Send invitation for")}{" "}
                <strong>{job.title}</strong>?
              </p>
              <button disabled={state === "busy"} onClick={() => pick(false)}>
                {t("Abbrechen", "Cancel")}
              </button>
              <button
                disabled={state === "busy"}
                className="primary"
                onClick={invite}
              >
                <Send />
                {t("Anfrage senden", "Send invitation")}
              </button>
            </div>
          ) : (
            <div className="row">
              <button
                aria-label={t("Vorheriges Profil", "Previous profile")}
                disabled={!index}
                onClick={() => step(-1)}
              >
                <ArrowLeft />
              </button>
              <button
                disabled={index >= rows.length - 1}
                onClick={() => step(1)}
              >
                {t("Weiter", "Next")}
                <ArrowRight />
              </button>
              {!card.requested && (
                <button className="primary" onClick={select}>
                  {t("Anfragen", "Invite")}
                </button>
              )}
            </div>
          )}
        </>
      ) : (
        <p>
          {t("Keine weiteren sichtbaren Profile", "No more visible profiles")}
        </p>
      )}
      {offset > 0 && (
        <button onClick={() => page(offset - 50)}>
          {t("Vorherige Seite", "Previous page")}
        </button>
      )}
      {rows.length === 50 && (
        <button onClick={() => page(offset + 50)}>
          {t("Weitere Profile", "More profiles")}
        </button>
      )}
    </details>
  );
}
export function Vacancies({ jobs, companies, videos, en, refresh }: { jobs: Job[]; companies: Company[]; videos: string[]; en: boolean; refresh: () => Promise<void> }) {
  const [stats, show] = useState<Metrics[]>([]);
  const [company, choose] = useState(0);
  const t = (de: string, eng: string) => (en ? eng : de);
  const organizations = new Map(companies.map(c => [c.id, c.name]));
  const current = organizations.has(company) ? company : companies[0]?.id || jobs[0]?.company;
  const [term,search]=useState("");
  const [office, setOffice] = useState("");
  const offices = [...new Set(jobs.filter(j => j.company === current).map(j => j.city + ", " + j.country))];
  const selectedOffice = offices.includes(office) ? office : "";
  const owners = new Set(companies.filter(c => c.owner && c.approved).map(c => c.id));
  const visible = jobs.filter((j) => j.company === current && j.title.toLocaleLowerCase().includes(term.trim().toLocaleLowerCase()) && (!selectedOffice || j.city + ", " + j.country === selectedOffice));
  const selected=new Set(visible.map(job=>job.id))
  const totals=stats.filter(metric=>selected.has(metric.id))
  useEffect(() => {
    let active = true;
    show([]);
    if (current)
      api<Metrics[]>("companies/" + current + "/analytics/")
        .then((r) => {
          if (active) show(r);
        })
        .catch(() => {
          if (active) show([]);
        });
    return () => {
      active = false;
    };
  }, [current, jobs]);
  if (!companies.length || !current) return null;
  return (
    <section className="vacancies">
      <label>
        {t("Unternehmen", "Organization")}
        <select
          value={current}
          onChange={(e) => { choose(Number(e.target.value)); setOffice("");search(""); }}
        >
          {[...organizations].map(([id, name]) => (
            <option key={id} value={id}>
              {displayName(name)}
            </option>
          ))}
        </select>
      </label>
      <label>{t("Standort", "Location")}
        <select value={selectedOffice} onChange={e => setOffice(e.target.value)}>
          <option value="">{t("Alle Standorte", "All locations")}</option>
          {offices.map(o => <option key={o}>{o}</option>)}
        </select>
      </label>
      <input type="search" style={{gridColumn:"1/-1"}} aria-label={t("Stellen durchsuchen","Search vacancies")} placeholder={t("Stellen durchsuchen","Search vacancies")} value={term} onChange={e=>search(e.target.value)}/>
      <Disconnect key={current} company={current} en={en} />
      <div className="metrics">
        <div>
          <strong>{visible.length}</strong>
          {t("Stellen", "Listed roles")}
        </div>
        <div>
          <strong>
            {stats.length ? totals.reduce((n, x) => n + x.unique_views, 0) : "–"}
          </strong>
          {t("Aufrufe", "Total job views")}
        </div>
        <div>
          <strong>
            {stats.length ? totals.reduce((n, x) => n + x.applications, 0) : "–"}
          </strong>
          {t("Eingänge", "Submissions")}
        </div>
      </div>
      {!visible.length && <p>{t("Keine Stellen an diesem Standort", "No vacancies at this location")}</p>}
      {visible.map((j) => {
        const metric = stats.find((x) => x.id === j.id);
        return (
          <section className="card vacancy" key={j.id}>
            <small>
              {j.city} · {j.country}
            </small>
            <h2>{displayName(j.title)}</h2>
            <p className="publication" data-state={j.publication_state}>{({live:t("Aktiv","Live"),scheduled:t("Geplant","Scheduled"),closed:t("Geschlossen","Closed"),suspended:t("Gesperrt","Suspended")} as Record<string,string>)[j.publication_state || ""]}</p>
            {owners.has(j.company) && <VacancyEditor job={j} videos={videos} en={en} refresh={refresh}
              offices={companies.find(company => company.id === j.company)?.locations ?? []}/>}
            <Shifts job={j.id} en={en} employer={true}/>
            {metric && (
              <p>
                {metric.unique_views} {t("Aufrufe", "views")} ·{" "}
                {metric.video_viewers} {t("Videozuschauer", "video viewers")} ·{" "}
                {metric.applications} {t("Eingänge", "submissions")}
              </p>
            )}
            <Spend job={j} en={en} />
            <Discovery job={j} en={en} />
          </section>
        );
      })}
    </section>
  );
}
export function CompanyEditor({
  logos,
  company,
  en,
  refresh,
}: {
  company: Company;
  logos: string[];
  en: boolean;
  refresh: (c: Company) => void;
}) {
  const [status, set] = useState("");
  const t = (de: string, eng: string) => (en ? eng : de);
  return (
    <section className="card">
      <small>
        {company.approved ? (
          <>
            <ShieldCheck size={17} /> {t("Verifiziert", "Verified")}
          </>
        ) : (
          t("In Prüfung", "Pending review")
        )}
      </small>
      <div className="identity">
        {company.logo ? <img width={60} height={60} alt="" src={"/api/assets/" + company.logo + "/image.jpg"} /> :
          <span className="monogram" aria-hidden>{company.name.slice(0,2).toUpperCase()}</span>}
        <div>
          <h2>{displayName(company.name)}</h2>
          {!!company.locations?.length && <p>{company.locations.join(" · ")}</p>}
        </div>
      </div>
      {company.description && <p className="companyBio">{company.description}</p>}
      <div className="row">{company.benefits.map((item,i)=><span className="skill" key={i}>{item}</span>)}</div>
      {company.owner && (
        <details className="companyEdit">
          <summary>{t("Firmenprofil bearbeiten","Edit company profile")}</summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = new FormData(e.currentTarget);
            set("busy");
            try {
              const result = await api<Company>(
                "companies/" + company.id + "/content/",
                {
                  description: form.get("description"),
                  ...(form.get("logo")
                    ? {
                        logo:
                          form.get("logo") === "remove"
                            ? null
                            : form.get("logo"),
                      }
                    : {}),
                  locations: String(form.get("locations") || "")
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                  benefits: String(form.get("benefits"))
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                },
                "PATCH",
              );
              refresh({ ...result, owner: true });
              set("saved");
            } catch {
              set("error");
            }
          }}
        >
          <label>
            {t("Über uns und Firmenkultur", "About us and culture")}
            <textarea
              name="description"
              defaultValue={company.description}
              maxLength={4000}
            />
          </label>
          <label>
            {t("Vorteile, mit Komma trennen", "Benefits, separated by commas")}
            <input name="benefits" defaultValue={company.benefits.join(", ")} />
          </label>
          <label>
            {t("Standorte, mit Komma trennen", "Locations, separated by commas")}
            <input name="locations" defaultValue={(company.locations || []).join(", ")} />
          </label>
          {(logos.length > 0 || company.logo) && (
            <fieldset key={company.logo || "none"} className="brandChoices">
              <legend>Logo</legend>
              <label><input type="radio" name="logo" value="" defaultChecked />{t("Unverändert","Keep current")}</label>
              {company.logo && <label><input type="radio" name="logo" value="remove" />{t("Entfernen","Remove")}</label>}
              {logos.filter(id=>id!==company.logo).map((id,index)=>(
                <label key={id}>
                  <input type="radio" name="logo" value={id} />
                  <img width={56} height={56} loading="lazy" src={"/api/assets/"+id+"/image.jpg"} alt={"Logo "+(index+1)} />
                </label>
              ))}
            </fieldset>
          )}
          <button className="primary" disabled={status === "busy"}>
            {t("Firmenprofil speichern", "Save company profile")}
          </button>
          {status === "saved" && (
            <p role="status">{t("Gespeichert", "Saved")}</p>
          )}
          {status === "error" && (
            <p role="alert">
              {t("Speichern fehlgeschlagen", "Could not save")}
            </p>
          )}
        </form>
        </details>
      )}
    </section>
  );
}


function VacancyEditor({job,videos,en,refresh,offices}:{job:Job;videos:string[];en:boolean;refresh:()=>Promise<void>;offices:string[]}) {
  const t=(de:string,eng:string)=>en?eng:de;
  const [busy,wait]=useState(false),[message,setMessage]=useState("");
  async function change(data:object) {
    if(busy)return;
    wait(true);setMessage("");
    try {await api("jobs/"+job.id+"/manage/",data,"PATCH");await refresh();setMessage(t("Gespeichert","Saved"));}
    catch {setMessage(t("Änderung fehlgeschlagen","Change failed"));}
    finally {wait(false);}
  }
  return <details>
    <summary>{t("Stelle verwalten","Manage vacancy")}</summary>
    <form onSubmit={e=>{
      e.preventDefault();
      const d=new FormData(e.currentTarget);
      const office = String(d.get("office") ?? "");
      void change({title:d.get("title"),description:d.get("description"),
        ...(office !== (job.office ?? "") ? {office} : {}),
        videos:["clip1","clip2","clip3"].map(key=>String(d.get(key)||"")).filter(Boolean)});
    }}>
      <label>{t("Stellentitel","Vacancy title")}<input name="title" defaultValue={job.title} required maxLength={140}/></label>
      <label>{t("Stellenbeschreibung","Vacancy description")}<textarea name="description" defaultValue={job.description} required maxLength={10000}/></label>
      <label>{t("Niederlassung", "Office")}
        <select name="office" defaultValue={job.office ?? ""} key={job.office}>
          <option value="">{t("Wie Arbeitsort", "Same as job city")}</option>
          {!!job.office && !offices.includes(job.office) && <option value={job.office}>{job.office}</option>}
          {offices.map(office => <option key={office} value={office}>{office}</option>)}
        </select>
      </label>
      {[0,1,2].map(i=><label key={i}>{i===0?t("Hauptvideo","Primary video"):t("Weiteres Video","Additional video")+" "+i}
        <select name={"clip"+(i+1)} defaultValue={job.videos[i]||""} key={job.videos.join(",")+":"+i}>
          <option value="">{t("Ohne Video","No video")}</option>
          {[...new Set([...job.videos,...videos])].map(id=><option value={id} key={id}>{id.slice(0,6)}</option>)}
        </select>
      </label>)}
      <button disabled={busy}>{t("Änderungen speichern","Save changes")}</button>
    </form>
    {job.publication_state!=="closed" && job.publication_state!=="suspended" && <button disabled={busy} onClick={()=>{if(window.confirm(t("Stelle endgültig schließen? Bestehende Bewerbungen bleiben erhalten.","Close vacancy permanently? Existing applications remain available.")))void change({close:true,consent:true});}}>{t("Stelle schließen","Close vacancy")}</button>}
    {message && <p role="status">{message}</p>}
  </details>;
}
