import { displayName, stageLabel } from "./display";
import { Thread, Avatar, participant } from "./Thread";
import {
  BriefcaseBusiness,
  Inbox as Tray,
  BellRing,
  Download, FileText, MessageCircle, ArrowLeft,
} from "lucide-react";
import { Heading, Blank, Skeleton } from "./surfaces";
import { useEffect, useRef, useState } from "react";
import { Hiring, Reminders } from "./Hiring";
import { ATS } from "./ATS";
import { api, Application, Asset, Company } from "./api";
import { Requests } from "./controls";
import { Shifts, MyShifts } from "./Shifts";
import { IntroductionPreview } from "./video";
import { AtsConsent } from "./AtsConnection";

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

type Cursor={id:number;activity:number};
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
    [selected, selectApp] = useState<number>(),
    [apps, setApps] = useState<Application[]>([]),
    [chat, setChat] = useState(false),
    [unread, onlyUnread] = useState(false),
    [search, find] = useState(""),
    [stage, filter] = useState(""),
    [sort, order] = useState(""),
    [target, focusApplication] = useState<number>(),
    [pages, setPages] = useState<Cursor[]>([]),
    [more, setMore] = useState(false),
    [error, setError] = useState(false);
  const serial = useRef(0);
  useEffect(() => {
    const follow = () => {
      const match = location.hash.match(/^#chat=([1-9]\d{0,14})$/);
      open(match ? Number(match[1]) : undefined);
    };
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, []);
  function enter(id: number) {
    history.pushState({ chat: id }, "", "#chat=" + id);
    open(id);
  }
  function leave() {
    if (history.state?.chat === thread) history.back();
    else if (location.hash.startsWith("#chat="))
      history.replaceState(null, "", location.pathname);
    open(undefined);
  }
  const before = pages.at(-1);
  function navigate(next: Cursor[]) {
    selectApp(undefined);
    serial.current++;
    open(undefined);

    setApps([]);
    setMore(false);
    setPending(true);
    setPages(next);
    window.scrollTo(0, 0);
  }
  async function inbox() {
    const id = ++serial.current;
    try {
      const params = new URLSearchParams({
        limit: "26",
        skill: chat ? "" : skill,
        search,
        stage,
        sort:chat?"activity":sort,
      });
      if (chat && unread) params.set("unread", "1");
      if (target) params.set("application", String(target));
      if (before)
        params.set(!chat&&sort === "oldest" ? "after" : "before", String(before.id));
      if(before&&chat)params.set("activity",String(before.activity));
      const rows = await api<Application[]>("applications/?" + params);
      if (id !== serial.current) return;
      const visible = rows.slice(0, 25);
      setApps(visible);
      setMore(rows.length > 25);
      setError(false);
    } catch {
      if (id === serial.current) {
        setError(true);
        if (navigator.onLine) setApps([]);
      }
    } finally {
      if (id === serial.current) setPending(false);
    }
  }
  useEffect(() => {
    inbox();
    const interval = setInterval(() => {
      if (!document.hidden && navigator.onLine && !thread) void inbox();
    }, 20000);
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let delay = 1000;
    let active = true;
    function connect() {
      if (!active || location.protocol !== "https:" || !navigator.onLine)
        return;
      if (socket && socket.readyState <= WebSocket.OPEN) return;
      clearTimeout(retry);
      socket = new WebSocket("wss://" + location.host + "/ws/");
      socket.onopen = () => {
        delay = 1000;
        void inbox();
      };
      socket.onmessage = () => {
        if (document.hidden) return;
        if (thread) window.dispatchEvent(new Event("videojob:conversation"));
        else void inbox();
      };
      socket.onclose = (event) => {
        if (!active) return;
        if (event.code === 4401) {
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
  }, [pages, thread, skill, chat, unread, search, stage, sort, target]);
  const current = apps.find(a => a.id === selected) ?? apps[0];
  const phase = (v:string) => en ? stageLabel(v) : status[v] || stageLabel(v);
  const date = (at:string) => new Date(at).toLocaleDateString(en ? "en-GB":"de-DE",{day:"numeric",month:"short",year:"numeric"});
  return (
    <section className="workspace inboxPage">
      <Heading icon={BriefcaseBusiness}>
        {t("Bewerbungen", "Applications")}
      </Heading>
      <div className="switcher">
        <button
          aria-pressed={!chat}
          onClick={() => {
            setChat(false);
            navigate([]);
          }}
        >
          {t("Übersicht", "Overview")}
        </button>
        <button
          aria-pressed={chat}
          onClick={() => {
            setChat(true);
            navigate([]);
          }}
        >
          {t("Nachrichten", "Messages")}
        </button>
      </div>
      {target ? (
        <button
          onClick={() => {
            focusApplication(undefined);
            navigate([]);
          }}
        >
          {t("Alle anzeigen", "Show all")}
        </button>
      ) : (
        <form
          className="findApps"
          onSubmit={(e) => {
            e.preventDefault();
            find(String(new FormData(e.currentTarget).get("q") || ""));
            navigate([]);
          }}
        >
          <input
            type="search"
            name="q"
            defaultValue={search}
            placeholder={t("Stelle, Firma oder Ort", "Job, company or city")}
            aria-label={t("Suche", "Search")}
          />
          <button>{t("Suchen", "Search")}</button>
          <select
            aria-label={t("Status", "Status")}
            value={stage}
            onChange={(e) => {
              filter(e.target.value);
              navigate([]);
            }}
          >
            <option value="">{t("Alle Phasen", "All stages")}</option>
            {Object.keys(status).map((k) => (
              <option key={k} value={k}>
                {en ? k.replaceAll("_", " ") : status[k]}
              </option>
            ))}
          </select>
          {!chat&&<select
            aria-label={t("Sortierung", "Sort")}
            value={sort}
            onChange={(e) => {
              order(e.target.value);
              navigate([]);
            }}
          >
            <option value="">{t("Neueste zuerst", "Newest first")}</option>
            <option value="oldest">
              {t("Älteste zuerst", "Oldest first")}
            </option>
          </select>}
          {chat && (
            <button
              type="button"
              aria-pressed={unread}
              onClick={() => {
                onlyUnread(!unread);
                navigate([]);
              }}
            >
              {t("Ungelesen", "Unread")}
            </button>
          )}
        </form>
      )}
      {!chat && (
        <>
          <details className="hub">
            <summary>
              {t("Termine und Mitteilungen", "Schedule and activity")}
            </summary>
            <div className="agenda">
              <details>
                <summary>
                  <BellRing size={17} aria-hidden />
                  {t("Erinnerungen", "Reminders")}
                </summary>
                <Reminders en={en} run={run} />
              </details>
              <CalendarPanel en={en} enter={enter} />
              {!employer && <MyShifts en={en} />}
              {!employer && (
                <AlertPanel
                  en={en}
                  visit={(id) => {
                    focusApplication(id);
                    filter("");
                    find("");
                    setSkill("");
                    navigate([]);
                  }}
                />
              )}
              <a href="/api/calendar/?download=ics">
                <Download size={16} aria-hidden />
                {t("Termine exportieren", "Export calendar")} · ICS
              </a>
            </div>
          </details>
          {employer ? (
            <details className="hub">
              <summary>
                {t("Fähigkeiten", "Skills")}
                {skill && " · " + skill}
              </summary>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSkill(
                    String(new FormData(e.currentTarget).get("skill") || ""),
                  );
                  navigate([]);
                }}
                className="grid"
              >
                <input
                  aria-label={t("Fähigkeit", "Skill")}
                  placeholder={t("Nach Fähigkeit filtern", "Filter by skill")}
                  defaultValue={skill}
                  name="skill"
                />
                <button>{t("Filtern", "Filter")}</button>
              </form>
            </details>
          ) : (
            <Requests en={en} refresh={inbox} open={enter} />
          )}
        </>
      )}
      {error && (
        <button onClick={() => inbox()}>
          {t("Erneut versuchen", "Retry")}
        </button>
      )}
      {pending && (
        <Skeleton label={t("Bewerbungen laden", "Loading applications")} />
      )}
      {!pending && !error && !apps.length && (
        <Blank
          icon={Tray}
          hint={
            chat || stage || search
              ? t(
                  "Prüfe deine Filter oder öffne eine Bewerbung.",
                  "Check your filters or open an application.",
                )
              : skill
                ? t("Versuche eine andere Fähigkeit.", "Try another skill.")
                : employer
                  ? t(
                      "Neue Bewerbungen auf deine Stellen erscheinen hier.",
                      "New applications to your jobs will appear here.",
                    )
                  : t(
                      "Nach dem Bewerben findest du hier den Status und deine Nachrichten.",
                      "Track each application and its messages here after you apply.",
                    )
          }
        >
          {chat
            ? t("Keine passenden Chats", "No matching conversations")
            : t("Keine Bewerbungen", "No applications")}
        </Blank>
      )}
      {thread && (
        <Thread
          key={thread}
          id={thread}
          en={en}
          employer={employer}
          status={status}
          instant={localInstant}
          close={leave}
        />
      )}
      {chat
        ? apps.map((a) => (
            <button className="chatRow" key={a.id} onClick={() => enter(a.id)}>
              <Avatar a={a} employer={employer} />
              <span>
                <strong>{participant(a, employer, en)}</strong>
                <span>{displayName(a.job)}</span>
                <span>
                  {a.preview
                    ? (a.preview.mine ? t("Du: ", "You: ") : "") +
                      a.preview.text
                    : t("Gespräch beginnen", "Start a conversation")}
                </span>
              </span>
              <span>
                {a.preview &&
                  new Date(a.preview.at).toLocaleString(
                    en ? "en-GB" : "de-DE",
                    new Date(a.preview.at).toDateString()===new Date().toDateString()?{timeStyle:"short"}:{ day: "numeric", month: "short" },
                  )}
                {a.unread > 0 && <b>{a.unread}</b>}
              </span>
            </button>
          ))
        : <div className={"pipeline" + (apps.length>1 ? " multiple" : "") + (selected === current?.id ? " chosen" : "")}>
          {apps.length>1 && <aside className="appList" aria-label={t("Bewerbungsliste","Application list")}>
            {apps.map(a=>{
              const at=a.history.find(h=>h.status==="submitted")?.at;
              return <button key={a.id} data-application={a.id} aria-current={a.id===current.id} onClick={()=>selectApp(a.id)}>
                <Avatar a={a} employer={employer}/>
                <span className="appInfo">
                  <strong>{participant(a,employer,en)} {a.unread>0 && <b>{a.unread}</b>}</strong>
                  <span>{displayName(a.job)} · {a.city}</span>
                  <span className="appMeta"><span className="statusChip" data-stage={a.status}>{phase(a.status)}</span>
                  {at && <time dateTime={at}>{date(at)}</time>}</span>
                </span>
              </button>
            })}
          </aside>}
          {apps.filter(a=>a.id===current?.id).map((a) => {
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
                {apps.length>1 && <button className="appBack" onClick={()=>selectApp(undefined)}><ArrowLeft size={16}/>{t("Alle Bewerbungen","All applications")}</button>}
                <div className="appHeader">
                  <Avatar a={a} employer={employer}/>
                  <div>
                    {employer && <h3>{participant(a,employer,en)}</h3>}
                    <h2>{displayName(a.job)}</h2>
                    <span>{a.city}{submitted && " · "+date(submitted.at)}</span>
                    <small>{displayName(a.company)} /{" "}<span className="statusChip" data-stage={a.status}>{phase(a.status)}</span></small>
                  </div>
                </div>
                <div className="row appActions">
                  <button className="primary"
                    onClick={() => {
                      enter(a.id);
                    }}
                  >
                    <MessageCircle size={16}/> Chat {a.unread > 0 && <b>{a.unread}</b>}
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
                            className={v==="rejected"?"decline":""} key={v}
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
                            {v==="rejected" ? t("Ablehnen","Decline") : phase(v)}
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
                        <button className="decline"
                          onClick={() =>
                            window.confirm(
                              t(
                                "Bewerbung endgültig zurückziehen? Der Chat wird geschlossen.",
                                "Withdraw this application permanently? The conversation will close.",
                              ),
                            ) && action("withdrawn")
                          }
                        >
                          {t("Zurückziehen", "Withdraw")}
                        </button>
                      </>
                    ))}
                </div>
                {a.documents.length>0 && <div className="files">{a.documents.map((id,i)=>(
                  <a key={id} download href={"/api/assets/"+id+"/document.pdf"}>
                    <FileText size={19}/>{t("Bewerbungsunterlage","Application document")} {i+1}.pdf<Download size={16}/>
                  </a>
                ))}</div>}
                <details>
                  <summary>{t("Verlauf", "Timeline")}</summary>
                  <ol className="journey">
                    {a.history.map((h, i) => (
                      <li key={i}>
                        {phase(h.status)}{" "}
                        ·{" "}
                        {new Date(h.at).toLocaleString(en ? "en-GB" : "de-DE")}
                      </li>
                    ))}
                  </ol>
                </details>
                {!employer && a.status === "rejected" && (
                  <p role="status">
                    {t(
                      "Das Unternehmen hat die Bewerbung abgelehnt.",
                      "The company declined your application.",
                    )}
                  </p>
                )}
                <p>
                  {a.anonymous
                    ? t("Anonym", "Anonymous")
                    : employer
                      ? a.profile.profession
                      : null}
                </p>
                {employer && a.profile.email && (
                  <details>
                    <summary>{t("Kontakt", "Contact")}</summary>
                    <a href={"mailto:"+a.profile.email}>{a.profile.email}</a>
                  </details>
                )}
                {a.message && <p>{a.message}</p>}
                {a.answers.length > 0 && (
                  <dl>
                    {a.answers.map((answer, i) => (
                      <div key={i}>
                        <dt>
                          {a.questions?.[i] ||
                            t("Antwort", "Answer") + " " + (i + 1)}
                        </dt>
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
                  <Shifts
                    job={a.job_id}
                    en={en}
                    employer={false}
                    applicationEligible={
                      !a.anonymous &&
                      !["withdrawn", "closed", "rejected"].includes(a.status)
                    }
                  />
                )}
                {!employer && a.photo && (
                  <img
                    width={96}
                    src={"/api/assets/" + a.photo + "/image.jpg"}
                    alt={t("Profilfoto", "Profile photo")}
                  />
                )}
                {a.intro && (
                  <>
                    <IntroductionPreview key={a.intro} id={a.intro} en={en} />
                    {!employer && (
                      <button
                        onClick={() => {
                          if (
                            window.confirm(
                              t(
                                "Freigabe des Videos widerrufen?",
                                "Revoke access to the video?",
                              ),
                            )
                          )
                            run(async () => {
                              await api(base + "revoke/", { asset: a.intro });
                              await inbox();
                            });
                        }}
                      >
                        {t("Videofreigabe widerrufen", "Revoke video access")}
                      </button>
                    )}
                  </>
                )}
                {!employer && !a.anonymous && !["withdrawn", "closed", "rejected", "hired"].includes(a.status) && (
                  <ShareIntroduction key={a.intro ?? "empty"} application={a} en={en} run={run} refresh={inbox} />
                )}
                {!employer && !a.anonymous && !["withdrawn", "closed", "rejected"].includes(a.status)
                  && <AtsConsent application={a.id} en={en} />}
              </section>
            );
          })}</div>}
      <div className="row">
        {pages.length > 0 && (
          <button onClick={() => navigate(pages.slice(0, -1))}>
            {t("Zurück", "Previous page")}
          </button>
        )}
        {more && (
          <button
            onClick={() => navigate([...pages, {id:apps[apps.length-1].id, activity:apps[apps.length-1].preview?.id||0}])}
          >
            {chat?t("Weitere Chats","More conversations"):t("Weitere Bewerbungen", "More applications")}
          </button>
        )}
      </div>
    </section>
  );
}

function CalendarPanel({
  en,
  enter,
}: {
  en: boolean;
  enter: (id: number) => void;
}) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [items, set] =
    useState<
      {
        id: number;
        starts: string;
        ends: string | null;
        meeting: string;
        application__job__title: string;
        application_id: number;
      }[]
    >();
  const [error, fail] = useState(false);
  async function reload() {
    try {
      set(await api<typeof items>("calendar/"));
      fail(false);
    } catch {
      set(undefined);
      fail(true);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void reload();
        else set(undefined);
      }}
    >
      <summary>
        {t(
          "Kalender · bestätigte Termine",
          "Calendar · confirmed appointments",
        )}
      </summary>
      <button onClick={() => void reload()}>
        {t("Aktualisieren", "Refresh")}
      </button>
      {items && <CalendarSubscription en={en} />}
      {error && (
        <p role="status">
          {t("Kalender nicht verfügbar", "Calendar unavailable")}
        </p>
      )}
      {items?.map((m) => (
        <div className="row" key={m.id}>
          <button onClick={() => enter(m.application_id)}>
            {new Date(m.starts).toLocaleString(en ? "en-GB" : "de-DE")}
            {m.ends
              ? " – " + new Date(m.ends).toLocaleString(en ? "en-GB" : "de-DE")
              : ""}{" "}
            ·{" "}
            {(
              {
                video: t("Video", "Video"),
                phone: t("Telefon", "Phone"),
                onsite: t("Vor Ort", "On site"),
              } as Record<string, string>
            )[m.meeting] || m.meeting}{" "}
            · {m.application__job__title}
          </button>
          <a href={`/api/calendar/?download=ics&interview=${m.id}`}
            aria-label={t("Termin exportieren", "Export appointment") + ": " + m.application__job__title}>
            <Download size={16} aria-hidden /> ICS
          </a>
        </div>
      ))}
      {items?.length === 0 && <p>{t("Keine Termine", "No appointments")}</p>}
    </details>
  );
}
function CalendarSubscription({ en }: { en: boolean }) {
  const t = (de: string, english: string) => en ? english : de;
  type Subscription = { available: boolean; enabled: boolean; url?: string };
  const [state, set] = useState<Subscription>();
  const [error, fail] = useState(false);
  const [busy, wait] = useState(false);
  const [copied, mark] = useState(false);

  async function change(method: "GET" | "POST" | "DELETE") {
    wait(true);
    fail(false);
    mark(false);
    try {
      set(await api<Subscription>("calendar/subscription/", method === "POST" ? { consent: true } : undefined, method));
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <details onToggle={(e) => { if (e.currentTarget.open && !state) void change("GET"); }}>
      <summary>{t("Kalender abonnieren", "Subscribe to calendar")}</summary>
      {state?.available && <>
        <p>{t(
          "Füge die private URL deinem Kalender als Abonnement hinzu. Geteilt werden nur Zeitpunkt und Dauer. Wer den Link hat, kann diese Daten lesen.",
          "Add the private URL to your calendar as a subscription. It shares appointment times and durations. Anyone with the link can read them.",
        )}</p>
        <div className="row">
          <button disabled={busy} onClick={() => {
            if (!state.enabled || window.confirm(t("Bisherigen Link widerrufen und ersetzen?", "Revoke and replace the old link?"))) void change("POST");
          }}>{state.enabled ? t("Link erneuern", "Replace link") : t("Privaten Link erstellen", "Create private link")}</button>
          {state.enabled && <button disabled={busy} onClick={() => void change("DELETE")}>{t("Link widerrufen", "Revoke link")}</button>}
        </div>
        {state.url && <label>
          {t("Private Kalender-URL", "Private calendar URL")}
          <input readOnly value={state.url} onFocus={(event) => event.target.select()} />
          <button type="button" onClick={async () => {
            try { await navigator.clipboard.writeText(state.url!); mark(true); }
            catch { mark(false); }
          }}>{copied ? t("Kopiert", "Copied") : t("Link kopieren", "Copy link")}</button>
        </label>}
      </>}
      {state && !state.available && <p>{t("Abonnements sind hier nicht verfügbar.", "Subscriptions are unavailable here.")}</p>}
      {error && <button disabled={busy} onClick={() => void change("GET")}>{t("Erneut versuchen", "Retry")}</button>}
    </details>
  );
}

function ShareIntroduction({ application, en, run, refresh }: {
  application: Application;
  en: boolean;
  run: (fn: () => Promise<void>) => void;
  refresh: () => Promise<void>;
}) {
  const t = (de: string, english: string) => en ? english : de;
  const [videos, setVideos] = useState<Asset[]>();
  const [asset, choose] = useState("");

  return (
    <details onToggle={(e) => {
      if (e.currentTarget.open) run(async () => {
        const assets = await api<Asset[]>("assets/");
        setVideos(assets.filter((a) => a.kind === "intro" && a.state === "ready" && a.approved && a.id !== application.intro));
      });
    }}>
      <summary>{application.intro ? t("Video ersetzen", "Replace video") : t("Vorstellungsvideo teilen", "Share introduction video")}</summary>
      {videos?.length === 0 && <p>{t("Lade ein Vorstellungsvideo in deinem Profil hoch und gib es frei.", "Upload and approve an introduction video in your profile.")}</p>}
      {!!videos?.length && <>
        <label>
          {t("Freigegebenes Video", "Approved video")}
          <select value={asset} onChange={(e) => choose(e.target.value)}>
            <option value="">{t("Video auswählen", "Choose video")}</option>
            {videos.map((v, index) => <option key={v.id} value={v.id}>
              {v.created ? new Date(v.created).toLocaleString(en ? "en-GB" : "de-DE") : index + 1}
            </option>)}
          </select>
        </label>
        {asset && <IntroductionPreview key={asset} id={asset} en={en} />}
        <button disabled={!asset} onClick={() => run(async () => {
          if (!window.confirm(t(`Video mit ${application.company} teilen?`, `Share this video with ${application.company}?`))) return;
          await api(`applications/${application.id}/introduction/`, { asset, consent: true });
          await refresh();
        })}>{t("Mit diesem Arbeitgeber teilen", "Share with this employer")}</button>
      </>}
    </details>
  );
}

function AlertPanel({
  en,
  visit,
}: {
  en: boolean;
  visit: (id: number) => void;
}) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [data, set] = useState<{
    events: {
      unread: boolean;
      id: number;
      application_id: number;
      application__job__title: string;
      status: string;
      created: string;
    }[];
    visits: { id: number; company__name: string; day: string }[];
  }>();
  const [open, show] = useState(false),
    [failed, fail] = useState(false);
  useEffect(() => {
    if (!open) return;
    let live = true;
    const refresh = () =>
      api<NonNullable<typeof data>>("notifications/?include_visits=1")
        .then((r) => {
          if (live) {
            set(r);
            fail(false);
          }
        })
        .catch(() => {
          if (live) {
            set(undefined);
            fail(true);
          }
        });
    void refresh();
    const timer = setInterval(refresh, 60000);
    return () => {
      live = false;
      clearInterval(timer);
      set(undefined);
    };
  }, [open]);
  return (
    <details onToggle={(e) => show(e.currentTarget.open)}>
      <summary>{t("Mitteilungen", "Notifications")}</summary>
      {failed && (
        <p role="alert">
          {t("Mitteilungen nicht verfügbar", "Notifications unavailable")}
        </p>
      )}
      {!data && !failed && open && <Skeleton label={t("Laden", "Loading")} />}
      {data?.visits.map((v) => (
        <p key={"v" + v.id}>
          {new Date(v.day + "T12:00").toLocaleDateString(
            en ? "en-GB" : "de-DE",
          )}{" "}
          · {v.company__name} · {t("Profil angesehen", "Profile viewed")}
        </p>
      ))}
      {data?.events.map((v) => (
        <button
          key={"e" + v.id}
          className="activityLink"
          onClick={async () => {
            if (v.unread)
              try {
                await api("notifications/", { read: v.id });
                set(
                  (prev) =>
                    prev && {
                      ...prev,
                      events: prev.events.map((item) =>
                        item.id === v.id ? { ...item, unread: false } : item,
                      ),
                    },
                );
              } catch {
                fail(true);
              }
            visit(v.application_id);
          }}
        >
          {v.unread && <b>{t("Neu", "New")}</b>}
          {new Date(v.created).toLocaleString(en ? "en-GB" : "de-DE")} ·{" "}
          {v.application__job__title} ·{" "}
          {en ? v.status.replaceAll("_", " ") : status[v.status] || v.status}
        </button>
      ))}
      {data && !data.events.length && !data.visits.length && (
        <p>{t("Keine Mitteilungen", "No notifications")}</p>
      )}
    </details>
  );
}
