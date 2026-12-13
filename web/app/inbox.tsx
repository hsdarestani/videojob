import { BriefcaseBusiness, Inbox as Tray, BellRing, Download } from "lucide-react";
import { Heading, Blank, Skeleton } from "./surfaces";
import { useEffect, useRef, useState } from "react";
import { Hiring, Reminders } from "./Hiring";
import { ATS } from "./ATS";
import { api, Application, Company, Message } from "./api";
import { Requests } from "./controls";
import { Shifts } from "./Shifts";
import { IntroductionPreview } from "./video";

// Reject missing and repeated civil minutes at DACH clock changes.
export function localInstant(value: string) {
  if (!value) return null;
  const date = new Date(value);
  const wall = (d: Date) =>
    new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  if (
    !Number.isFinite(date.getTime()) ||
    wall(date) !== value ||
    wall(new Date(date.getTime() + 3600000)) === value
  )
    return null;
  return date.toISOString();
}

const status: Record<string, string> = {
    submitted: "Eingegangen",
    match: "Match",
    rejected: "Abgelehnt",
    withdrawn: "Zurückgezogen",
    shortlist: "Engere Wahl",
    interview_requested: "Terminvorschlag",
    interview_scheduled: "Termin bestätigt",
    viewed: "Gesehen",
    offer: "Angebot",
    review: "In Prüfung",
    interview_completed: "Gespräch abgeschlossen",
    trial: "Probearbeit",
    negotiation: "Verhandlung",
    contract_received: "Vertrag erhalten",
    signed: "Unterzeichnet",
    hired: "Eingestellt",
    closed: "Geschlossen",
  };

export function Inbox({
  companies,
  en,
  employer,
  run,
  tell,
}: {
  en: boolean;
  employer: boolean;
  companies: Company[];
  run: (fn: () => Promise<void>) => void;
  tell: (v: string) => void;
}) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [skill, setSkill] = useState(""),
    [thread, open] = useState<number>(),
    [pending, setPending] = useState(true),
    [apps, setApps] = useState<Application[]>([]),
    [messages, read] = useState<Message[]>([]),
    [pages, setPages] = useState<number[]>([]),
    [more, setMore] = useState(false),
    [error, setError] = useState(false);
  const serial = useRef(0);
  const before = pages.at(-1);
  function navigate(next: number[]) {
    serial.current++;
    open(undefined);
    read([]);
    setApps([]);
    setMore(false);
    setPending(true);
    setPages(next);
    window.scrollTo(0, 0);
  }
  async function inbox() {
    const id = ++serial.current;
    try {
      const params = new URLSearchParams({ limit: "26", skill });
      if (before) params.set("before", String(before));
      const rows = await api<Application[]>("applications/?" + params);
      if (id !== serial.current) return;
      const visible = rows.slice(0, 25);
      setApps(visible);
      setMore(rows.length > 25);
      setError(false);
      if (thread && visible.some((a) => a.id === thread)) {
        const data = await api<Message[]>(
          "applications/" + thread + "/messages/",
        );
        if (id === serial.current) read(data);
      } else read([]);
    } catch {
      if (id === serial.current) {
        read([]);
        setApps([]);
        setMore(false);
        setError(true);
      }
    } finally {
      if (id === serial.current) setPending(false);
    }
  }
  useEffect(() => {
    inbox();
    const interval = setInterval(inbox, 20000);
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let delay = 1000;
    let active = true;
    function connect() {
      if (!active || location.protocol !== "https:" || !navigator.onLine) return;
      if (socket && socket.readyState <= WebSocket.OPEN) return;
      clearTimeout(retry);
      socket = new WebSocket("wss://" + location.host + "/ws/");
      socket.onopen = () => {
        delay = 1000;
        void inbox();
      };
      socket.onmessage = inbox;
      socket.onclose = (event) => {
        if (!active) return;
        if (event.code === 4401) {
          read([]);
          setApps([]);
          setError(true);
          return;
        }
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 30000);
      };
    }
    function resume() {
      if (document.visibilityState === "visible") {
        void inbox();
        connect();
      }
    }
    connect();
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      active = false;
      serial.current++;
      clearInterval(interval);
      clearTimeout(retry);
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
      if (socket) {
        socket.onopen = socket.onmessage = socket.onclose = null;
        socket.close();
      }
    };
  }, [pages, thread, skill]);
  return (
    <section className="workspace inboxPage">
      <Heading icon={BriefcaseBusiness}>
        {t("Bewerbungen", "Applications")} · {apps.length}
        {more ? "+" : ""}
      </Heading>
      <div className="agenda">
      <details>
        <summary><BellRing size={17} aria-hidden />{t("Erinnerungen", "Reminders")}</summary>
        <Reminders en={en} run={run} />
      </details>
      <CalendarPanel en={en}/>
      {!employer&&<AlertPanel en={en}/>}
      <a href="/api/calendar/?download=ics">
        <Download size={16} aria-hidden />{t("Termine exportieren", "Export calendar")} · ICS
      </a>
      </div>
      {employer ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSkill(String(new FormData(e.currentTarget).get("skill") || ""));
            navigate([]);
          }}
          className="grid"
        >
          <input
            aria-label={t("Fähigkeit", "Skill")}
            placeholder={t("Nach Fähigkeit filtern", "Filter by skill")}
            name="skill"
          />
          <button>{t("Filtern", "Filter")}</button>
        </form>
      ) : (
        <Requests en={en} refresh={inbox} />
      )}
      {error && (
        <button onClick={() => inbox()}>
          {t("Erneut versuchen", "Retry")}
        </button>
      )}
      {pending && <Skeleton label={t("Bewerbungen laden", "Loading applications")} />}
      {!pending && !error && !apps.length && (
        <Blank icon={Tray} hint={skill ? t("Versuche eine andere Fähigkeit.", "Try another skill.") : employer
          ? t("Neue Bewerbungen auf deine Stellen erscheinen hier.", "New applications to your jobs will appear here.")
          : t("Nach dem Bewerben findest du hier den Status und deine Nachrichten.", "Track each application and its messages here after you apply.")}>
          {t("Keine Bewerbungen", "No applications")}
        </Blank>
      )}
      {apps.map((a) => {
        const owner = companies.some(
          (c) => c.id === a.company_id && c.owner && c.approved,
        );
        const submitted = a.history.find((h) => h.status === "submitted");
        const contract = [
          "offer",
          "negotiation",
          "contract_received",
          "signed",
          "hired",
        ].includes(a.status);
        let base = "applications/" + a.id + "/";
        const action = (path: string, data = {}) =>
          run(async () => {
            await api(base + path + "/", data);
            await inbox();
          });
        return (
          <section className="card application" key={a.id}>
            <small>
              {a.company} / <span className="statusChip">{en ? a.status.replaceAll("_", " ") : status[a.status] || a.status}</span>
            </small>
            <h2>{a.job}</h2>
            {!employer && submitted && (
              <p>
                {t("Bewerbung eingegangen", "Application received")} ·{" "}
                <time dateTime={submitted.at}>
                  {new Date(submitted.at).toLocaleString(
                    en ? "en-GB" : "de-DE",
                  )}
                </time>
              </p>
            )}
            {!employer && a.status === "rejected" && (
              <p role="status">
                {t(
                  "Das Unternehmen hat die Bewerbung abgelehnt.",
                  "The company declined your application.",
                )}
              </p>
            )}
            <p>
              {a.anonymous ? t("Anonym", "Anonymous") : a.profile.email} ·{" "}
              {a.profile.profession}
            </p>
            {a.message && <p>{a.message}</p>}
            {a.answers.length > 0 && (
              <dl>
                {a.answers.map((answer, i) => (
                  <div key={i}>
                    <dt>{a.questions?.[i] || t("Antwort", "Answer") + " " + (i + 1)}</dt>
                    <dd>{answer}</dd>
                  </div>
                ))}
              </dl>
            )}
            {employer && !a.anonymous && a.status !== "withdrawn" && (
              <a href={"/api/" + base + "export/"}>
                {t("Bewerbung exportieren", "Export application")}
              </a>
            )}
            {employer &&
              !a.anonymous &&
              !["withdrawn", "closed", "rejected", "hired"].includes(
                a.status,
              ) && <ATS en={en} application={a} />}
            {!a.anonymous && contract && (!employer || owner) && (
              <Hiring
                key={a.status}
                a={a}
                employer={employer}
                en={en}
                run={run}
                reload={inbox}
              />
            )}
            {!employer && a.job_id > 0 && (
              <Shifts job={a.job_id} en={en} employer={false}
                applicationEligible={!a.anonymous && !["withdrawn", "closed", "rejected"].includes(a.status)} />
            )}
            {a.photo && (
              <img
                width={96}
                src={"/api/assets/" + a.photo + "/image.jpg"}
                alt={t("Profilfoto", "Profile photo")}
              />
            )}
            {a.intro && (
              <>
                <IntroductionPreview key={a.intro} id={a.intro} en={en} />
                {!employer && <button onClick={() => {
                  if (window.confirm(t("Freigabe des Videos widerrufen?", "Revoke access to the video?")))
                    run(async () => {
                      await api(base + "revoke/", { asset: a.intro });
                      await inbox();
                    });
                }}>{t("Videofreigabe widerrufen", "Revoke video access")}</button>}
              </>
            )}
            {a.documents.map((id) => (
              <a key={id} href={"/api/assets/" + id + "/document.pdf"}>
                PDF
              </a>
            ))}
            <div className="row">
              <button
                onClick={() => {
                  read([]);
                  open(thread === a.id ? undefined : a.id);
                }}
              >
                Chat
              </button>
              {!["withdrawn", "hired", "rejected", "closed"].includes(
                a.status,
              ) &&
                (employer ? (
                  <>
                    {(!contract
                      ? ["shortlist", "match", "rejected"]
                      : a.status === "signed"
                        ? []
                        : ["rejected"]
                    ).map((v) => (
                      <button
                        key={v}
                        onClick={() => {
                          if (
                            v !== "rejected" ||
                            window.confirm(
                              t(
                                "Bewerbung endgültig ablehnen und die Person benachrichtigen?",
                                "Decline the application and notify the applicant? This cannot be undone.",
                              ),
                            )
                          )
                            action(v);
                        }}
                      >
                        {en ? v : status[v]}
                      </button>
                    ))}
                    {a.status !== "contract_received" &&
                      a.status !== "signed" && (
                        <select
                          aria-label={t("Phase ändern", "Change stage")}
                          value=""
                          onChange={(e) => {
                            const v = e.target.value;
                            if (
                              v &&
                              window.confirm(
                                t("Phase ändern?", "Change stage?"),
                              )
                            )
                              action(v);
                          }}
                        >
                          <option value="">
                            {t("Weitere Phasen", "More stages")}
                          </option>
                          {[
                            ...(!contract
                              ? [
                                  "viewed",
                                  "review",
                                  "interview_requested",
                                  "interview_completed",
                                  "trial",
                                ]
                              : []),
                            ...(owner && !a.anonymous
                              ? ["offer", "negotiation"]
                              : []),
                          ]
                            .filter((v) => v !== a.status)
                            .map((v) => (
                              <option key={v} value={v}>
                                {en ? v.replaceAll("_", " ") : status[v]}
                              </option>
                            ))}
                        </select>
                      )}
                    {owner && ["offer", "signed"].includes(a.status) && (
                      <button
                        onClick={() =>
                          window.confirm(
                            t(
                              "Einstellung endgültig bestätigen?",
                              "Confirm hire permanently?",
                            ),
                          ) && action("hired")
                        }
                      >
                        {t("Einstellung bestätigen", "Confirm hire")}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {a.anonymous && (
                      <button
                        onClick={() =>
                          window.confirm(
                            t(
                              "E-Mail und Profil für diese Firma freigeben?",
                              "Release email and profile to this company?",
                            ),
                          ) && action("reveal", { consent: true })
                        }
                      >
                        {t("Profil freigeben", "Reveal profile")}
                      </button>
                    )}
                    <button onClick={() => action("withdrawn")}>
                      {t("Zurückziehen", "Withdraw")}
                    </button>
                  </>
                ))}
            </div>
            {thread === a.id && (
              <>
                <p>
                  {a.history
                    .map((h) => (en ? h.status.replaceAll("_"," ") : status[h.status] || h.status) + " · " + new Date(h.at).toLocaleString(en ? "en-GB" : "de-DE"))
                    .join(" → ")}
                </p>
                {messages.map((m) => (
                  <p className={m.mine ? "mine" : ""} key={m.id}>
                    {m.kind === "note" ? "🔒 " : ""}
                    {m.text}{" "}
                    {m.starts &&
                      new Date(m.starts).toLocaleString(
                        en ? "en-GB" : "de-DE",
                        { dateStyle: "medium", timeStyle: "long" },
                      )}{" "}
                    {m.ends && (
                      <>
                        {" "}
                        –{" "}
                        {new Date(m.ends).toLocaleTimeString(
                          en ? "en-GB" : "de-DE",
                          { timeStyle: "short" },
                        )}{" "}
                        ·{" "}
                        {m.meeting === "phone"
                          ? t("Telefon", "Phone")
                          : m.meeting === "onsite"
                            ? t("Vor Ort", "On site")
                            : "Video"}
                      </>
                    )}
                    {m.cancelled
                      ? t(" · Abgesagt", " · Cancelled")
                      : m.accepted && t(" · Bestätigt", " · Confirmed")}
                    {m.starts &&
                      !m.cancelled &&
                      Date.parse(m.starts) > Date.now() &&
                      !["withdrawn", "rejected", "closed"].includes(
                        a.status,
                      ) && (
                        <>
                          <button
                            onClick={() =>
                              window.confirm(
                                t("Termin absagen?", "Cancel interview?"),
                              ) && action("messages", { cancel: m.id })
                            }
                          >
                            {t("Termin absagen", "Cancel interview")}
                          </button>
                          {!contract && !m.accepted && !m.mine && (
                            <button
                              onClick={() =>
                                action("messages", { accept: m.id })
                              }
                            >
                              {t("Annehmen", "Accept")}
                            </button>
                          )}
                        </>
                      )}
                  </p>
                ))}
                {!["withdrawn", "closed", "rejected"].includes(a.status) &&
                  (!a.anonymous || employer) && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const { starts, minutes, meeting, ...d } =
                          Object.fromEntries(
                            new FormData(e.currentTarget),
                          ) as Record<string, string>;
                        const time =
                          d.kind === "interview" ? localInstant(starts) : null;
                        if (d.kind === "interview" && !time)
                          return tell(
                            t(
                              "Eindeutige Ortszeit für den Termin wählen",
                              "Choose an unambiguous local interview time",
                            ),
                          );
                        e.currentTarget.reset();
                        action("messages", {
                          ...d,
                          ...(time
                            ? {
                                starts: time,
                                minutes: Number(minutes),
                                meeting,
                              }
                            : {}),
                        });
                      }}
                    >
                      <input aria-label="Message" required name="text" />
                      <select name="kind" aria-label="Type">
                        {!a.anonymous && <option value="chat">Chat</option>}
                        {!a.anonymous && !contract && (
                          <option value="interview">Interview</option>
                        )}
                        {employer && (
                          <option value="note">
                            {t("Interne Notiz", "Private note")}
                          </option>
                        )}
                      </select>
                      {!a.anonymous && !contract && (
                        <details>
                          <summary>
                            {t("Termindetails", "Interview details")}
                          </summary>
                          <label>
                            {t("Termin", "Interview")} ·{" "}
                            {Intl.DateTimeFormat().resolvedOptions().timeZone}
                            <input
                              name="starts"
                              aria-label="Interview"
                              type="datetime-local"
                            />
                          </label>
                          <label>
                            {t("Dauer in Minuten", "Minutes")}
                            <input
                              type="number"
                              defaultValue={30}
                              name="minutes"
                              min={5}
                              max={480}
                            />
                          </label>
                          <label>
                            {t("Format", "Format")}
                            <select name="meeting">
                              <option value="phone">
                                {t("Telefon", "Phone")}
                              </option>
                              <option value="video">Video</option>
                              <option value="onsite">
                                {t("Vor Ort", "On site")}
                              </option>
                            </select>
                          </label>
                        </details>
                      )}
                      <button className="primary">{t("Senden", "Send")}</button>
                    </form>
                  )}
              </>
            )}
          </section>
        );
      })}
      <div className="row">
        {pages.length > 0 && (
          <button onClick={() => navigate(pages.slice(0, -1))}>
            {t("Zurück", "Previous page")}
          </button>
        )}
        {more && (
          <button
            onClick={() => navigate([...pages, apps[apps.length - 1].id])}
          >
            {t("Weitere Bewerbungen", "More applications")}
          </button>
        )}
      </div>
    </section>
  );
}


function CalendarPanel({en}:{en:boolean}){
  const t=(de:string,eng:string)=>en?eng:de;
  const [items,set]=useState<{id:number;starts:string;ends:string|null;meeting:string;application_id:number}[]>();
  const [error,fail]=useState(false);
  async function reload(){try{set(await api<typeof items>("calendar/"));fail(false);}catch{set(undefined);fail(true);}}
  return <details onToggle={e=>{if(e.currentTarget.open)void reload();else set(undefined);}}>
    <summary>{t("Kalender · bestätigte Termine","Calendar · confirmed appointments")}</summary>
    <button onClick={()=>void reload()}>{t("Aktualisieren","Refresh")}</button>
    {error&&<p role="status">{t("Kalender nicht verfügbar","Calendar unavailable")}</p>}
    {items?.map(m=><p key={m.id}>{new Date(m.starts).toLocaleString(en?"en-GB":"de-DE")}{m.ends?" – "+new Date(m.ends).toLocaleString(en?"en-GB":"de-DE"):""} · {({video:t("Video","Video"),phone:t("Telefon","Phone"),onsite:t("Vor Ort","On site")} as Record<string,string>)[m.meeting]||m.meeting} · #{m.application_id}</p>)}
    {items?.length===0&&<p>{t("Keine Termine","No appointments")}</p>}
  </details>;
}
function AlertPanel({en}:{en:boolean}){
  const t=(de:string,eng:string)=>en?eng:de;
  const [data,set]=useState<{events:{id:number;application__job__title:string;status:string;created:string}[];visits:{id:number;company__name:string;day:string}[]}>();
  const [open,show]=useState(false);
  useEffect(()=>{if(!open)return;let live=true;
    const refresh=()=>api<NonNullable<typeof data>>("notifications/?include_visits=1").then(r=>{if(live)set(r);}).catch(()=>{if(live)set(undefined);});
    void refresh();const timer=setInterval(refresh,60000);
    return()=>{live=false;clearInterval(timer);set(undefined);};
  },[open]);
  return <details onToggle={e=>show(e.currentTarget.open)}>
    <summary>{t("Mitteilungen","Notifications")}</summary>
    {data?.visits.map(v=><p key={"v"+v.id}>{v.day} · {v.company__name} · {t("Profil angesehen","Profile viewed")}</p>)}
    {data?.events.map(v=><p key={"e"+v.id}>{new Date(v.created).toLocaleString(en?"en-GB":"de-DE")} · {v.application__job__title} · {en ? v.status.replaceAll("_"," ") : status[v.status] || v.status}</p>)}
    {data&&!data.events.length&&!data.visits.length&&<p>{t("Keine Mitteilungen","No notifications")}</p>}
  </details>;
}
