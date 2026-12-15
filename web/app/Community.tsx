import { CalendarDays, UsersRound, RefreshCw } from "lucide-react";
import { Heading, Blank } from "./surfaces";
import { useState, useEffect, FormEvent } from "react";
import { api, Profile, Company, Job } from "./api";
import { localInstant } from "./inbox";

type EventRow = {
  id: number;
  title: string;
  kind: string;
  organization: string;
  starts: string;
  ends: string;
  capacity: number;
  occupied: number;
  description: string;
  published: boolean;
  registered: boolean;
  provider?: string;
  fair?: number;
  fair_title?: string;
  video_live?: boolean;
  manageable?: boolean;
  company__name?: string;
};
type Question = { id: number; body: string; answer: string };
type Review = {
  id: number;
  body: string;
  score: number;
  published: boolean;
  kind: string;
  application__job__company__name: string;
};
type Network = {
  companies: Company[];
  pool: { company_id: number; company__name: string }[];
  visits: { day: string; company__name: string }[];
  daily: Job[];
  popular: { name: string; fans: number }[];
  deadlines: { id: number; title: string; expires: string }[];
  eligible: { id: number; job__title: string; status: string }[];
  own: Review[];
  reviews: Review[];
};
type Card = { card: string; profession: string; city: string };
type Agenda = {title: string; registered: boolean; sessions: EventRow[]};
function values(e: FormEvent<HTMLFormElement>) {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<
    string,
    string
  >;
}
export function Community({
  en,
  me,
  jobs,
  companies,
}: {
  en: boolean;
  me: Profile;
  jobs: Job[];
  companies: Company[];
}) {
  const host = me.role === "employer",
    t = (de: string, eng: string) => (en ? eng : de);
  const [network, setNetwork] = useState<Network>(),
    [events, setEvents] = useState<EventRow[]>([]),
    [fairs, setFairs] = useState<EventRow[]>([]);
  const [notice, tell] = useState(""),
    [code, share] = useState(""),
    [pool, select] = useState(""),
    [cards, list] = useState<Card[]>([]),
    [detail, show] = useState<Record<string, string[]>>({});
  const [active, enter] = useState(0),
    [questions, read] = useState<Question[]>([]),
    [kind, choose] = useState("live");
  const [filter, filterBy] = useState("all");
  const [agenda, showAgenda] = useState<{id: number; data: Agenda}>();
  const visible = agenda?.data.sessions ?? events.filter(ev => filter === "all" ||
    (filter === "mine" ? ev.registered : ev.kind === filter));
  const [busy, lock] = useState(false);
  const kinds: Record<string, string> = {
    live: t("Live-Recruiting", "Live recruiting"),
    course: t("Kurs", "Course"),
    fair: t("Karrieremesse", "Career fair"),
  };
  const date = (v: string) =>
    new Date(v).toLocaleString(en ? "en-GB" : "de-DE", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  async function run(work: () => Promise<void>, success = "") {
    lock(true);
    tell("");
    try {
      await work();
      tell(success);
    } catch (error) {
      tell(error instanceof Error ? error.message : t("Fehler", "Error"));
    } finally {
      lock(false);
    }
  }
  async function load() {
    const rows = await api<EventRow[]>("programmes/");
    setEvents(rows);
    if (host) setFairs(await api<EventRow[]>("programmes/?fairs=1"));
    else setNetwork(await api<Network>("network/"));
    if (agenda) showAgenda({id: agenda.id, data: await api<Agenda>(`programmes/${agenda.id}/agenda/`)});
  }
  useEffect(() => {
    void run(load);
  }, []);
  const saved = t("Gespeichert", "Saved");
  const post = (action: string, data: object) =>
    run(async () => {
      const result = await api<Network & { code: string }>("network/", {
        ...data,
        action,
      });
      if (action === "refer") share(result.code);
      else setNetwork(result);
    }, saved);
  const room = (id: number, action?: string, data?: object) =>
    run(
      async () => {
        const rows = await api<Question[]>(
          "programmes/" + id + "/",
          action ? { action, ...data } : undefined,
        );
        if (rows) {
          enter(id);
          read(rows);
        } else {
          enter(0);
          read([]);
          await load();
        }
      },
      action ? saved : "",
    );
  const consent = (label: string) => (
    <label>
      <input type="checkbox" required name="consent" />
      {label}
    </label>
  );
  const options = companies
    .filter((c) => c.approved)
    .map((c) => (
      <option key={c.id} value={c.id}>
        {c.name}
      </option>
    ));
  const path = "network/?company=" + pool;
  return (
    <section className="workspace communityPage">
      <Heading icon={UsersRound} action={<button className="refresh" aria-label={t("Aktualisieren","Refresh")}
        onClick={() =>
          run(async () => {
            enter(0);
            list([]);
            show({});
            await load();
          })
        }
      >
        <RefreshCw aria-hidden />
      </button>}>Community</Heading>
      <div role="status">{notice}</div>
      <fieldset disabled={busy} style={{ padding: 0, border: 0, minWidth: 0 }}>
        {host && (
          <>
            <details className="card">
              <summary>
                {t("Veranstaltung vorschlagen", "Propose an event")}
              </summary>
              <form
                onSubmit={(e) => {
                  const d = values(e);
                  const form = e.currentTarget;
                  const starts = localInstant(d.starts),
                    ends = localInstant(d.ends);
                  if (!starts || !ends)
                    return tell(
                      t(
                        "Eindeutige Ortszeit wählen",
                        "Choose unambiguous local times",
                      ),
                    );
                  run(
                    async () => {
                      await api("programmes/", {
                        ...d,
                        kind,
                        starts,
                        ends,
                        fair: d.fair || null,
                        provider: d.provider || null,
                      });
                      form.reset();
                      choose("live");
                      await load();
                    },
                    t("Zur Prüfung eingereicht", "Pending review"),
                  );
                }}
              >
                <label>
                  {t("Firma", "Company")}
                  <select name="company" required>
                    {options}
                  </select>
                </label>
                <label>
                  {t("Format", "Format")}
                  <select value={kind} onChange={(e) => choose(e.target.value)}>
                    {Object.entries(kinds).map(([v, label]) => (
                      <option key={v} value={v}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
                {kind === "live" && (
                  <label>
                    {t("Messestand", "Fair booth")}
                    <select name="fair">
                      <option value="">
                        {t("Eigenständig", "Standalone")}
                      </option>
                      {fairs.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.company__name} · {f.title} · {date(f.starts)} –{" "}
                          {date(f.ends)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {kind === "course" && (
                  <label>
                    {t(
                      "Zugelassener HTTPS-Link (optional)",
                      "Approved HTTPS link (optional)",
                    )}
                    <input type="url" name="provider" />
                  </label>
                )}
                <label>
                  {t("Titel", "Title")}
                  <input name="title" maxLength={120} required />
                </label>
                <label>
                  {t("Beschreibung", "Description")}
                  <textarea name="description" maxLength={1000} required />
                </label>
                <label>
                  Start
                  <input type="datetime-local" name="starts" required />
                </label>
                <label>
                  {t("Ende", "End")}
                  <input type="datetime-local" name="ends" required />
                </label>
                <label>
                  {t("Plätze", "Seats")}
                  <input
                    name="capacity"
                    type="number"
                    min={1}
                    max={500}
                    required
                  />
                </label>
                <button className="primary">
                  {t("Zur Prüfung senden", "Submit for review")}
                </button>
              </form>
            </details>
            <details className="card">
              <summary>{en ? "Talent pool" : "Talentpool"}</summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  show({});
                  list([]);
                  run(async () => list(await api<Card[]>(path)));
                }}
              >
                <label>
                  {t("Firma", "Company")}
                  <select
                    value={pool}
                    required
                    onChange={(e) => {
                      select(e.target.value);
                      list([]);
                      show({});
                    }}
                  >
                    <option value="">—</option>
                    {options}
                  </select>
                </label>
                <button>{t("Profile laden", "Load profiles")}</button>
              </form>
              {cards.map((c) => (
                <div key={c.card}>
                  <button
                    onClick={() =>
                      run(async () => {
                        show({});
                        const d = await api<Record<string, unknown>>(path, {
                          card: c.card,
                        });
                        show({
                          [c.card]: Object.entries(d).map(
                            ([k, v]) => k + " · " + String(v),
                          ),
                        });
                      })
                    }
                  >
                    {c.profession || t("Profil", "Profile")} · {c.city}
                  </button>
                  {detail[c.card] && (
                    <p>
                      {detail[c.card].join(" / ") ||
                        t("Keine Angaben", "No details")}
                    </p>
                  )}
                </div>
              ))}
            </details>
          </>
        )}
        <h2>{agenda?.data.title ?? t("Messen, Kurse & Live-Veranstaltungen", "Fairs, courses & live events")}</h2>
        {agenda && <button onClick={() => { enter(0); read([]); showAgenda(undefined); }}>{t("Alle Veranstaltungen", "All events")}</button>}
        {!agenda && events.length > 0 && <div className="row eventTabs">
          {Object.entries({all:t("Alle","All"), ...kinds, ...(!host ? {mine:t("Angemeldet","Registered")}:{})}).map(([key,label]) =>
            <button type="button" key={key} aria-pressed={key===filter} onClick={()=>filterBy(key)}>{label}</button>)}
        </div>}
        {!busy && !visible.length && (
          <Blank icon={CalendarDays}>{t("Keine Veranstaltungen", "No events available")}</Blank>
        )}
        {visible.map((ev) => (
          <details className="card eventDetail" key={ev.id}>
            <summary>
              <time dateTime={ev.starts}>{date(ev.starts)}</time>
              <strong>{ev.title}</strong>
              <span>{ev.organization} · {kinds[ev.kind]}</span>
              {ev.fair_title && <span>{ev.fair_title}</span>}
              {ev.registered && <b>✓ {t("Angemeldet","Registered")}</b>}
            </summary>
            <div className="eventCapacity">
              <progress aria-label={t("Belegte Plätze","Seats taken")} value={ev.occupied} max={ev.capacity}/>
              <span>{ev.occupied} / {ev.capacity}</span>
            </div>
            <p>{date(ev.starts)} – {date(ev.ends)}</p>
            <p>{ev.description}</p>
            {ev.kind === "fair" && ev.published && <button onClick={() => run(async () => {
              enter(0); read([]);
              showAgenda({id: ev.id, data: await api<Agenda>(`programmes/${ev.id}/agenda/`)});
            })}>{t("Messeprogramm öffnen", "Open fair agenda")}</button>}
            {ev.provider && (
              <a
                style={{ color: "var(--pop)" }}
                href={ev.provider}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t("Zum Kurs", "Visit course")} ·{" "}
                {new URL(ev.provider).hostname}
              </a>
            )}
            {host ? (
              ev.published && ev.manageable !== false ? (
                <button onClick={() => room(ev.id, "close")}>
                  {t("Veröffentlichung beenden", "Unpublish")}
                </button>
              ) : !ev.published ? (
                <p>{t("Nicht veröffentlicht", "Unpublished")}</p>
              ) : null
            ) : ev.registered ? (
              <button onClick={() => room(ev.id, "cancel")}>
                {t("Abmelden und Fragen löschen", "Cancel and erase questions")}
              </button>
            ) : ev.fair &&
              !(agenda?.id === ev.fair ? agenda?.data.registered : events.some((f) => f.id === ev.fair && f.registered)) ? (
              <p>
                {t("Zuerst zur Messe anmelden", "Register for the fair first")}
              </p>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  room(ev.id, "register", { consent: true });
                }}
              >
                {consent(
                  t("Ich stimme der Teilnahme zu.", "I consent to attendance."),
                )}
                <button disabled={ev.occupied >= ev.capacity}>
                  {t("Anmelden", "Register")}
                </button>
              </form>
            )}
            {((host && ev.manageable !== false) || ev.registered) &&
              ev.published &&
              Date.parse(ev.starts) <= Date.now() &&
              Date.now() < Date.parse(ev.ends) && (
                <>
                  {ev.video_live && <a className="primary" href={`/live/${ev.id}`}>
                    {host ? t("Livevideo starten", "Start live video") : t("Livevideo ansehen", "Watch live video")}
                  </a>}
                  <button className="primary" onClick={() => room(ev.id)}>
                    {t("Fragen laden", "Load questions")}
                  </button>
                  {active === ev.id && (
                    <>
                      {!host && (
                        <form onSubmit={(e) => room(ev.id, "ask", values(e))}>
                          <label>
                            {t(
                              "Frage (nach Antwort öffentlich im Raum)",
                              "Question (visible in the room once answered)",
                            )}
                            <textarea required name="body" maxLength={500} />
                          </label>
                          <button>{t("Fragen", "Ask")}</button>
                        </form>
                      )}
                      {questions.map((q) => (
                        <div key={q.id}>
                          <strong>{q.body}</strong>
                          <p>{q.answer}</p>
                          {host && (
                            <>
                              <form
                                onSubmit={(e) =>
                                  room(ev.id, "answer", {
                                    ...values(e),
                                    id: q.id,
                                  })
                                }
                              >
                                <label>
                                  {t("Antwort", "Answer")}
                                  <textarea
                                    name="answer"
                                    required
                                    maxLength={800}
                                    defaultValue={q.answer}
                                  />
                                </label>
                                <button>
                                  {t(
                                    "Antwort veröffentlichen",
                                    "Publish answer",
                                  )}
                                </button>
                              </form>
                              <button
                                onClick={() =>
                                  room(ev.id, "hide", { id: q.id })
                                }
                              >
                                {t("Ausblenden", "Hide")}
                              </button>
                              <button
                                onClick={() => room(ev.id, "ban", { id: q.id })}
                              >
                                {t("Person sperren", "Ban attendee")}
                              </button>
                            </>
                          )}
                        </div>
                      ))}
                    </>
                  )}
                </>
              )}
          </details>
        ))}
        {network && (
          <>
            <details className="card">
              <summary>{en ? "Talent pool" : "Talentpool"}</summary>
              {network.pool.map((c) => (
                <button
                  key={c.company_id}
                  onClick={() => post("leave", { company: c.company_id })}
                >
                  {c.company__name} · {t("Verlassen", "Leave")}
                </button>
              ))}
              {me.visibility === "visible" &&
              ["active", "open"].includes(me.availability) ? (
                <form
                  onSubmit={(e) => {
                    const d = values(e);
                    e.currentTarget.reset();
                    post("join", { ...d, consent: true });
                  }}
                >
                  <label>
                    {t("Firma", "Company")}
                    <select name="company" required>
                      {network.companies
                        .filter(
                          (c) =>
                            !network.pool.some((p) => p.company_id === c.id),
                        )
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  {consent(
                    t(
                      "Diese Firma darf meine Profilkarte ansehen.",
                      "This employer may view my profile card.",
                    ),
                  )}
                  <button>{t("Beitreten", "Join")}</button>
                </form>
              ) : (
                <p>
                  {t(
                    "Im Profil sichtbar und verfügbar werden.",
                    "Set your profile to visible and available first.",
                  )}
                </p>
              )}
              {network.visits.map((v) => (
                <p key={v.day + v.company__name}>
                  {t("Besuch", "Visit")} · {v.day} · {v.company__name}
                </p>
              ))}
            </details>
            <details className="card">
              <summary>{t("Empfehlungscode", "Referral code")}</summary>
              {jobs.length > 0 && (
                <form onSubmit={(e) => post("refer", values(e))}>
                  <label>
                    Job
                    <select name="job" required onChange={() => share("")}>
                      {jobs.map((j) => (
                        <option key={j.id} value={j.id}>
                          {j.title} · {j.city}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button>{t("Code erstellen", "Generate code")}</button>
                  {code && <p>{code}</p>}
                </form>
              )}
              <form
                onSubmit={(e) =>
                  post("attribute", { ...values(e), consent: true })
                }
              >
                <label>
                  {t("Erhaltener Code", "Received code")}
                  <input name="code" required />
                </label>
                {consent(
                  t(
                    "Meine eingereichte, nicht anonyme Bewerbung zuordnen.",
                    "Attribute my submitted, non-anonymous application.",
                  ),
                )}
                <button>{t("Code einlösen", "Redeem code")}</button>
              </form>
            </details>
            <details className="card">
              <summary>{t("Bewertungen", "Reviews")}</summary>
              {network.eligible.map((a) => (
                <form
                  key={a.id}
                  onSubmit={(e) =>
                    post("review", {
                      ...values(e),
                      application: a.id,
                      consent: true,
                    })
                  }
                >
                  <strong>{a.job__title}</strong>
                  <label>
                    {t("Thema", "Topic")}
                    <select name="kind">
                      <option value="process">
                        {t("Bewerbung", "Application")}
                      </option>
                      {a.status === "hired" && (
                        <option value="employee">
                          {t("Arbeitgeber", "Employer")}
                        </option>
                      )}
                    </select>
                  </label>
                  <label>
                    {t("Sterne", "Stars")}
                    <input
                      type="number"
                      min={1}
                      max={5}
                      name="score"
                      required
                    />
                  </label>
                  <label>
                    {t("Erfahrung", "Experience")}
                    <textarea name="body" maxLength={800} required />
                  </label>
                  {consent(
                    t(
                      "Zur moderierten Veröffentlichung freigeben.",
                      "Allow publication after moderation.",
                    ),
                  )}
                  <button>
                    {t("Einreichen oder ersetzen", "Submit or replace")}
                  </button>
                </form>
              ))}
              {network.own.map((r) => (
                <div key={r.id}>
                  <p>
                    {r.published
                      ? t("Veröffentlicht", "Published")
                      : t("Nicht veröffentlicht", "Unpublished")}{" "}
                    · {r.body}
                  </p>
                  <button onClick={() => post("remove", { id: r.id })}>
                    {t("Löschen", "Delete")}
                  </button>
                </div>
              ))}
              {!network.reviews.length && (
                <p>{t("Noch keine Bewertungen", "No reviews yet")}</p>
              )}
              {network.reviews.map((r) => (
                <div key={r.id}>
                  <strong>
                    {r.application__job__company__name} ·{" "}
                    {r.kind === "employee"
                      ? t("Arbeitgeber", "Employer")
                      : t("Bewerbung", "Application")}{" "}
                    · {r.score}/5
                  </strong>
                  <p>{r.body}</p>
                  <button onClick={() => post("flag", { id: r.id })}>
                    {t("Bewertung melden", "Report review")}
                  </button>
                </div>
              ))}
            </details>
            {(network.daily.length > 0 || network.deadlines.length > 0) && <h2>{t("Heute", "Today")}</h2>}
            {network.daily.map((j) => (
              <a
                style={{ color: "var(--pop)", display: "block" }}
                key={j.id}
                href={"#job=" + j.id}
              >
                {j.title} · {j.city}
              </a>
            ))}
            {network.deadlines.map((j) => (
              <a
                style={{ color: "var(--pop)", display: "block" }}
                key={j.id}
                href={"#job=" + j.id}
              >
                {t("Bewerbungsfrist", "Deadline")} · {j.title} ·{" "}
                {date(j.expires)}
              </a>
            ))}
            {network.popular.length > 0 && (
              <h2>
                {t(
                  "Beliebte Arbeitgeber · 7 Tage",
                  "Popular employers · 7 days",
                )}
              </h2>
            )}
            {network.popular.map((c, i) => (
              <p key={i}>
                {c.name} · {c.fans} {t("Personen mit Likes", "unique likers")}
              </p>
            ))}
          </>
        )}
      </fieldset>
    </section>
  );
}
