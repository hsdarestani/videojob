"use client";
import { useEffect, useRef, useState, FormEvent } from "react";
import {
  ArrowUpRight,
  Bookmark,
  BriefcaseBusiness,
  ChevronDown,
  ChevronUp,
  Compass,
  Heart,
  List,
  MapPin,
  Moon,
  Sun,
  UserRound,
  LogOut,
  Verified,
  Send,
  Plus,
  Clapperboard,
} from "lucide-react";
import { api, Job, Profile, Company, Application, Message, Asset } from "./api";
import { SearchFields, ProfileFields, Pipeline, Requests } from "./controls";
import { Clip } from "./video";
const fields = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<
    string,
    string
  >;
};
export default function Home() {
  const [skill, setSkill] = useState("");
  const [en, language] = useState(false),
    [light, theme] = useState(false),
    [register, signUp] = useState(false),
    [role, choose] = useState("candidate");
  const [me, identify] = useState<Profile>(),
    [jobs, setJobs] = useState<Job[]>([]),
    [companies, setCompanies] = useState<Company[]>([]),
    [apps, setApps] = useState<Application[]>([]),
    [assets, setAssets] = useState<Asset[]>([]);
  const [page, go] = useState("feed"),
    [mode, filter] = useState("for-you"),
    [query, search] = useState(""),
    [index, move] = useState(0),
    [details, show] = useState(false),
    [apply, confirm] = useState(false),
    [anonymous, hide] = useState(false);
  const [thread, open] = useState<number>(),
    [messages, read] = useState<Message[]>([]),
    [notice, tell] = useState(""),
    [busy, wait] = useState(false);
  const t = (de: string, eng: string) => (en ? eng : de),
    employer = me?.role === "employer",
    job = jobs[index],
    touch = useRef([0, 0]);
  const kinds: Record<string, string> = {
    full: t("Vollzeit", "Full time"),
    part: t("Teilzeit", "Part time"),
    mini: "Minijob",
    apprenticeship: t("Ausbildung", "Apprenticeship"),
    internship: t("Praktikum", "Internship"),
    temporary: t("Befristet", "Temporary"),
  };
  const options = Object.entries(kinds).map(([v, l]) => (
    <option key={v} value={v}>
      {l}
    </option>
  ));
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
  };
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    tell("");
    try {
      await fn();
    } catch (err) {
      tell((err as Error).message);
    } finally {
      wait(false);
    }
  }
  const refresh = async () => identify(await api<Profile>("me/"));
  const load = async () =>
    setJobs(await api<Job[]>("jobs/?mode=" + mode + "&" + query));
  const inbox = async () => {
    setApps(
      await api<Application[]>(
        "applications/" + (skill ? "?skill=" + encodeURIComponent(skill) : ""),
      ),
    );
    if (thread)
      read(await api<Message[]>("applications/" + thread + "/messages/"));
  };
  const files = async () => setAssets(await api<Asset[]>("assets/"));
  useEffect(() => {
    language(localStorage.lang === "en");
    theme(localStorage.theme === "light");
    refresh().catch(() => {});
  }, []);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "de";
  }, [en]);
  useEffect(() => {
    if (!me) return;
    let active = true;
    api<Job[]>("jobs/?mode=" + mode + "&" + query)
      .then((v) => {
        if (active) {
          setJobs(v);
          move(0);
        }
      })
      .catch((e) => tell(e.message));
    if (employer) api<Company[]>("companies/").then(setCompanies);
    files();
    return () => {
      active = false;
    };
  }, [me, mode, query]);
  useEffect(() => {
    if (!me) return;
    const sync = () =>
      inbox().catch(() => {
        read([]);
        setApps([]);
      });
    sync();
    const interval = setInterval(sync, 20000);
    const ws =
      location.protocol === "https:"
        ? new WebSocket("wss://" + location.host + "/ws/")
        : null;
    if (ws) ws.onmessage = sync;
    return () => {
      clearInterval(interval);
      ws?.close();
    };
  }, [me, thread, page, skill]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => tell(""), 5500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (job && page === "feed" && !employer) {
      api("jobs/" + job.id + "/view/", {}).catch(() => {});
      const id = jobs[index + 1]?.videos[0];
      if (id) fetch("/api/assets/" + id + "/index.m3u8").catch(() => {});
    }
  }, [job?.id, page]);
  function next(n: number) {
    move(Math.max(0, Math.min(jobs.length - 1, index + n)));
    show(false);
  }
  function signal(action: string, enabled = true) {
    run(async () => {
      await api("jobs/" + job.id + "/" + action + "/", { enabled });
      if (action === "skip") {
        move(0);
        show(false);
      }
      await load();
    });
  }
  function send(d: Record<string, string> = {}) {
    run(async () => {
      await api("jobs/" + job.id + "/apply/", {
        consent: true,
        anonymous: !!d.anonymous,
        message: d.message || "",
        answers: job.questions.map((_, i) => d["q" + i]),
        documents: d.cv ? [d.cv] : [],
      });
      confirm(false);
      show(false);
      move(0);
      await load();
      await inbox();
      tell(t("Bewerbung gesendet", "Application sent"));
    });
  }
  function request() {
    if (!me?.profession || !me.city) {
      go("profile");
      tell(t("Beruf und Ort ergänzen", "Add profession and city"));
      return;
    }
    if (me.preferences.instant && !job.questions.length) send();
    else {
      hide(false);
      confirm(true);
    }
  }
  const change = (p: string) => {
    go(p);
    show(false);
    open(undefined);
    read([]);
    tell("");
  };
  const account = (e: FormEvent<HTMLFormElement>) => {
    const d = fields(e);
    run(async () => {
      await api("auth/" + (register ? "register" : "login") + "/", {
        ...d,
        role,
        consent: !!d.consent,
      });
      await refresh();
      change("feed");
    });
  };
  const themeButtons = (
    <>
      <button
        onClick={() => {
          localStorage.lang = en ? "de" : "en";
          language(!en);
        }}
      >
        {en ? "DE" : "EN"}
      </button>
      <button
        aria-label={t("Farbschema", "Theme")}
        onClick={() => {
          localStorage.theme = light ? "dark" : "light";
          theme(!light);
        }}
      >
        {light ? <Moon /> : <Sun />}
      </button>
    </>
  );
  const brand = (
    <strong className="brand">
      <i />
      videojob
    </strong>
  );
  const logo = (
    <header>
      {brand}
      <div>{themeButtons}</div>
    </header>
  );
  const sandbox = process.env.NEXT_PUBLIC_SANDBOX === "1";
  const enter = (role: string) =>
    run(async () => {
      await api("demo/", { role });
      location.reload();
    });
  function upload(kind: string) {
    if (sandbox) return null;
    return (
      <div className="stack">
        <label>
          {kind === "job"
            ? t("Jobvideo · bis 3 Min.", "Job clip · up to 3 min")
            : kind.toUpperCase()}
          <input
            type="file"
            accept={kind === "job" ? "video/*" : "application/pdf"}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file)
                run(async () => {
                  const form = new FormData();
                  form.append("file", file);
                  form.append("kind", kind);
                  await api("assets/", form);
                  await files();
                });
            }}
          />
        </label>
        {assets
          .filter((a) => a.kind === kind)
          .map((a) => (
            <div key={a.id}>
              {a.id.slice(0, 6)} · {a.state}{" "}
              {a.state === "ready" && !a.approved && (
                <button
                  onClick={() =>
                    run(async () => {
                      await api("assets/" + a.id + "/approve/", {
                        consent: true,
                      });
                      await files();
                    })
                  }
                >
                  {t("Freigeben", "Approve")}
                </button>
              )}
            </div>
          ))}
        <button onClick={() => files()}>{t("Aktualisieren", "Refresh")}</button>
      </div>
    );
  }
  return (
    <main className={light ? "light" : ""}>
      {notice && <output role="status">{notice}</output>}
      {!me ? (
        <div className="gate">
          {logo}
          <section className="intro">
            <small>DACH &nbsp; / &nbsp; STUDIO 01</small>
            <h1>
              {t("Dein Job.", "Your job.")}
              <br />
              {t("In Bewegung.", "In motion.")}
            </h1>
            <div className="orbit">
              <i />
              <i />
              <i />
            </div>
          </section>
          <section className="entry">
            {sandbox ? (
              <>
                <h2>{t("Teste VideoJob", "Try VideoJob")}</h2>
                <p>
                  {t(
                    "Privater Testbereich für drei Stunden. Bitte nur erfundene Angaben machen. Du kannst im Profil die Rolle wechseln.",
                    "Private three-hour sandbox. Use fictional details only. Switch roles in your profile.",
                  )}
                </p>
                <div className="stack">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => enter("candidate")}
                  >
                    {t("Ich suche Arbeit", "I want a job")}
                    <ArrowUpRight />
                  </button>
                  <button onClick={() => enter("employer")}>
                    {t("Ich suche Personal", "I’m hiring")}
                    <ArrowUpRight />
                  </button>
                </div>
              </>
            ) : (
              <>
                <h2>
                  {register
                    ? t("Los geht’s", "Get started")
                    : t("Willkommen zurück", "Welcome back")}
                </h2>
                <p>
                  {t(
                    "Testumgebung · Nur fiktive Daten verwenden.",
                    "Sandbox · Synthetic information only.",
                  )}
                </p>
                {register && (
                  <div className="row">
                    {["candidate", "employer"].map((v, i) => (
                      <button
                        key={v}
                        aria-pressed={role === v}
                        onClick={() => choose(v)}
                      >
                        {i
                          ? t("Ich suche Personal", "I’m hiring")
                          : t("Ich suche Arbeit", "I want a job")}
                      </button>
                    ))}
                  </div>
                )}
                <form onSubmit={account}>
                  <label>
                    E-Mail
                    <input
                      type="email"
                      name="email"
                      required
                      autoComplete="email"
                    />
                  </label>
                  <label>
                    {t("Passwort", "Password")}
                    <input
                      type="password"
                      name="password"
                      minLength={8}
                      required
                      autoComplete={
                        register ? "new-password" : "current-password"
                      }
                    />
                  </label>
                  {register && (
                    <>
                      <label>
                        {t("Alter", "Age")}
                        <select name="age" required defaultValue="">
                          <option value="" disabled>
                            16+
                          </option>
                          <option>16-17</option>
                          <option value="adult">18+</option>
                        </select>
                      </label>
                      <label>
                        <input type="checkbox" name="consent" required />
                        {t(
                          "Ich stimme der Speicherung meiner Testdaten zu.",
                          "I agree to storage of my test data.",
                        )}
                      </label>
                    </>
                  )}
                  <button disabled={busy} className="primary">
                    {register
                      ? t("Konto erstellen", "Create account")
                      : t("Anmelden", "Sign in")}
                    <ArrowUpRight />
                  </button>
                </form>
                <button onClick={() => signUp(!register)}>
                  {register
                    ? t("Zur Anmeldung", "Back to sign in")
                    : t("Neu registrieren", "Register")}
                </button>
              </>
            )}
          </section>
        </div>
      ) : (
        <>
          <nav>
            {brand}
            {[
              [
                "feed",
                employer ? t("Stellen", "Jobs") : t("Entdecken", "Discover"),
                Compass,
              ],
              ...(employer ? [] : [["list", t("Suche", "Search"), List]]),
              ["inbox", t("Bewerbungen", "Applications"), BriefcaseBusiness],
              [
                "profile",
                employer ? t("Firma", "Company") : t("Profil", "Profile"),
                UserRound,
              ],
            ].map(([p, label, Icon]) => (
              <button
                key={String(p)}
                aria-pressed={page === p}
                onClick={() => change(String(p))}
              >
                <Icon />
                {String(label)}
              </button>
            ))}
            <div className="tools">
              {themeButtons}
              <button
                aria-label={t("Abmelden", "Sign out")}
                onClick={() =>
                  run(async () => {
                    await api("me/", {});
                    location.reload();
                  })
                }
              >
                <LogOut />
              </button>
            </div>
          </nav>
          {!employer && page === "feed" ? (
            <section className="viewer">
              <div className="tabs">
                {[
                  ["for-you", t("Für dich", "For you")],
                  ["following", t("Gefolgt", "Following")],
                  ["trending", "Trending"],
                  ["saved", t("Merkliste", "Saved")],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    aria-pressed={mode === v}
                    onClick={() => {
                      search("");
                      filter(v);
                      show(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {job ? (
                <article
                  className={"reel tone" + (job.id % 3)}
                  key={job.id}
                  onTouchStart={(e) =>
                    (touch.current = [
                      e.touches[0].clientX,
                      e.touches[0].clientY,
                    ])
                  }
                  onTouchEnd={(e) => {
                    if (details) return;
                    let x = e.changedTouches[0].clientX - touch.current[0],
                      y = e.changedTouches[0].clientY - touch.current[1];
                    if (Math.max(Math.abs(x), Math.abs(y)) < 65) return;
                    if (Math.abs(x) > Math.abs(y))
                      x > 0 ? request() : signal("skip");
                    else next(y < 0 ? 1 : -1);
                  }}
                >
                  {job.videos.length ? (
                    <Clip id={job.videos[0]} en={en} />
                  ) : (
                    <div className="art" aria-hidden>
                      {job.organization.name.slice(0, 2)}
                    </div>
                  )}
                  <div className="rail">
                    {[
                      [
                        Heart,
                        t("Gefällt mir", "Like"),
                        job.liked,
                        () => signal("like", !job.liked),
                      ],
                      [
                        Bookmark,
                        t("Merken", "Save"),
                        job.saved,
                        () => signal("save", !job.saved),
                      ],
                      [
                        Plus,
                        t("Folgen", "Follow"),
                        me.following.includes(job.company),
                        () =>
                          run(async () => {
                            await api("companies/" + job.company + "/follow/", {
                              enabled: !me.following.includes(job.company),
                            });
                            await refresh();
                          }),
                      ],
                    ].map(([Icon, label, on, fn]: any) => (
                      <button
                        key={label}
                        aria-label={label}
                        title={label}
                        aria-pressed={on}
                        onClick={fn}
                      >
                        <Icon />
                      </button>
                    ))}
                  </div>
                  <div className="info">
                    <span className="eyebrow">
                      {job.organization.name} <Verified size={17} />
                    </span>
                    <h2>
                      <button onClick={() => show(!details)}>
                        {job.title}
                      </button>
                    </h2>
                    <div className="meta">
                      <MapPin size={16} />
                      {job.city}, {job.country} · {kinds[job.employment]}
                    </div>
                    {job.salary && (
                      <b>
                        {job.salary.toLocaleString(en ? "en" : "de")}{" "}
                        {job.currency} /{" "}
                        {en
                          ? job.period
                          : (
                              {
                                year: "Jahr",
                                month: "Monat",
                                hour: "Std.",
                              } as Record<string, string>
                            )[job.period]}
                      </b>
                    )}
                    {details && (
                      <div className="description">
                        <p>{job.description}</p>
                        <p>{job.organization.description}</p>
                        <button
                          onClick={() => {
                            const reason = window.prompt(
                              t(
                                "Grund für die Meldung",
                                "Reason for reporting",
                              ),
                            );
                            if (reason)
                              run(async () => {
                                await api("jobs/" + job.id + "/report/", {
                                  reason,
                                });
                                tell(t("Gemeldet", "Reported"));
                              });
                          }}
                        >
                          {t("Melden", "Report")}
                        </button>
                        <button onClick={() => signal("skip")}>
                          {t("Kein Interesse", "Skip")}
                        </button>
                        <button
                          onClick={() =>
                            run(async () => {
                              await api(
                                "companies/" + job.company + "/block/",
                                {},
                              );
                              show(false);
                              await refresh();
                            })
                          }
                        >
                          {t("Firma blockieren", "Block company")}
                        </button>
                      </div>
                    )}
                    <div className="row">
                      <button className="primary" onClick={request}>
                        {t("Bewerben", "Apply")}
                        <ArrowUpRight />
                      </button>
                      <button onClick={() => show(!details)}>Details</button>
                    </div>
                  </div>
                </article>
              ) : (
                <section className="empty">
                  <Clapperboard />
                  <h2>{t("Keine weiteren Treffer", "No more results")}</h2>
                  <button
                    onClick={() => {
                      search("");
                      filter("for-you");
                      load();
                    }}
                  >
                    {t("Aktualisieren", "Refresh")}
                  </button>
                </section>
              )}
              <div className="step">
                <button
                  aria-label="Previous"
                  disabled={!index}
                  onClick={() => next(-1)}
                >
                  <ChevronUp />
                </button>
                {jobs.length ? index + 1 : 0} / {jobs.length}
                <button
                  aria-label="Next"
                  disabled={index >= jobs.length - 1}
                  onClick={() => next(1)}
                >
                  <ChevronDown />
                </button>
              </div>
            </section>
          ) : null}
          {apply && job && (
            <div className="overlay">
              <section role="dialog" aria-modal="true" aria-label={job.title}>
                <h2>{job.title}</h2>
                <p>{job.organization.name}</p>
                <form onSubmit={(e) => send(fields(e))}>
                  {!job.questions.length && (
                    <label>
                      <input
                        type="checkbox"
                        name="anonymous"
                        checked={anonymous}
                        onChange={() => hide(!anonymous)}
                      />
                      {t("Anonym bewerben", "Apply anonymously")}
                    </label>
                  )}
                  {!anonymous && (
                    <>
                      <p>
                        {t(
                          "Geteilt werden E-Mail, Beruf, Ort und Profilangaben inklusive Lebenslauf.",
                          "Shares email, profession, city and profile preferences including CV.",
                        )}
                      </p>
                      <textarea
                        name="message"
                        aria-label="Message"
                        placeholder={t(
                          "Nachricht (optional)",
                          "Message (optional)",
                        )}
                      />
                      <select name="cv" aria-label="CV">
                        <option value="">
                          {t("Ohne Anhang", "No attachment")}
                        </option>
                        {assets
                          .filter((a) => a.kind === "cv" && a.approved)
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              CV {a.id.slice(0, 6)}
                            </option>
                          ))}
                      </select>
                    </>
                  )}
                  {job.questions.map((q, i) => (
                    <label key={i}>
                      {q}
                      <input required name={"q" + i} />
                    </label>
                  ))}
                  <button className="primary" disabled={busy}>
                    {t("Jetzt absenden", "Send application")}
                    <Send />
                  </button>
                </form>
                <button onClick={() => confirm(false)}>
                  {t("Abbrechen", "Cancel")}
                </button>
              </section>
            </div>
          )}
          {page === "list" && (
            <section className="workspace">
              <h1>{t("Stellen suchen", "Find roles")}</h1>
              <form
                className="grid"
                onSubmit={(e) => {
                  let d = fields(e);
                  filter("for-you");
                  search(new URLSearchParams(d).toString());
                }}
              >
                <input aria-label="Job" placeholder="Job" name="q" />
                <input
                  name="city"
                  aria-label="City"
                  placeholder={t("Ort", "City")}
                />
                <select name="employment" aria-label="Type">
                  <option value="">{t("Alle", "All")}</option>
                  {options}
                </select>
                <label>
                  <input type="checkbox" name="remote" value="true" />
                  Remote
                </label>
                <SearchFields en={en} />
                <button className="primary">{t("Suchen", "Search")}</button>
              </form>
              {jobs.map((j, i) => (
                <button
                  className="tile"
                  key={j.id}
                  onClick={() => {
                    go("feed");
                    move(i);
                    show(true);
                  }}
                >
                  {j.title} · {j.city} · {j.organization.name}
                  <ArrowUpRight />
                </button>
              ))}
            </section>
          )}
          {page === "profile" && (
            <section className="workspace">
              <h1>
                {employer
                  ? t("Organisation", "Organization")
                  : t("Mein Profil", "My profile")}
              </h1>
              {employer ? (
                <>
                  {companies.map((c) => (
                    <p key={c.id}>
                      {c.name} ·{" "}
                      {c.approved
                        ? t("Verifiziert", "Verified")
                        : t("In Prüfung", "Pending review")}
                    </p>
                  ))}
                  <form
                    onSubmit={(e) => {
                      let d = fields(e);
                      run(async () => {
                        await api("companies/", d);
                        setCompanies(await api<Company[]>("companies/"));
                      });
                    }}
                  >
                    <label>
                      {t("Firmenname", "Company name")}
                      <input name="name" required />
                    </label>
                    <label>
                      {t("Über uns", "About us")}
                      <textarea name="description" />
                    </label>
                    <button className="primary">
                      {t("Prüfung beantragen", "Request review")}
                    </button>
                  </form>
                  {upload("job")}
                </>
              ) : (
                <>
                  <form
                    onSubmit={(e) => {
                      const { instant, skills, languages, cv, ...d } =
                        fields(e);
                      const preferences: Record<string, unknown> = {
                        relocate: !!d.pref_relocate,
                        permits: ["DE", "AT", "CH"].filter(
                          (c) => d["permit_" + c],
                        ),
                      };
                      for (const k in d)
                        if (k.startsWith("pref_") && k !== "pref_relocate") {
                          const key = k.slice(5);
                          if (d[k])
                            preferences[key] =
                              key === "interests"
                                ? d[k].split(",").map((a) => a.trim())
                                : d[k];
                          delete d[k];
                        }
                      run(async () => {
                        await api(
                          "me/",
                          {
                            ...d,
                            preferences: {
                              ...preferences,
                              instant: !!instant,
                              cv,
                              skills: skills.split(",").filter(Boolean),
                              languages: languages.split(",").filter(Boolean),
                            },
                          },
                          "PATCH",
                        );
                        await refresh();
                        tell(t("Gespeichert", "Saved"));
                      });
                    }}
                  >
                    <label>
                      {t("Wunschberuf", "Profession")}
                      <input
                        required
                        name="profession"
                        defaultValue={me.profession}
                      />
                    </label>
                    <label>
                      {t("Ort", "City")}
                      <input required name="city" defaultValue={me.city} />
                    </label>
                    <label>
                      {t("Arbeitsmodell", "Employment")}
                      <select name="employment" defaultValue={me.employment}>
                        {options}
                      </select>
                    </label>
                    <ProfileFields me={me} en={en} />
                    {(["skills", "languages"] as const).map((k) => (
                      <label key={k}>
                        {k === "skills"
                          ? t("Fähigkeiten", "Skills")
                          : t("Sprachen", "Languages")}
                        <input
                          name={k}
                          defaultValue={me.preferences[k]?.join(",")}
                        />
                      </label>
                    ))}
                    <label>
                      CV
                      <textarea name="cv" defaultValue={me.preferences.cv} />
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="instant"
                        defaultChecked={me.preferences.instant}
                      />
                      {t(
                        "Sofort mit E-Mail, Profil und Lebenslauf bewerben",
                        "Apply instantly with email, profile and CV",
                      )}
                    </label>
                    <button className="primary">
                      {t("Speichern", "Save profile")}
                    </button>
                  </form>
                  {upload("cv")}
                  <button
                    onClick={() => {
                      if (
                        window.confirm(
                          t(
                            "Likes, Aufrufe und übersprungene Stellen löschen?",
                            "Remove likes, views and skipped jobs?",
                          ),
                        )
                      )
                        run(async () => {
                          await api("reset/", { consent: true });
                          await load();
                          tell(t("Zurückgesetzt", "Reset complete"));
                        });
                    }}
                  >
                    {t("Empfehlungen zurücksetzen", "Reset recommendations")}
                  </button>
                </>
              )}
              {sandbox && (
                <button
                  className="primary"
                  onClick={() => enter(employer ? "candidate" : "employer")}
                >
                  {employer
                    ? t("Zur Bewerberansicht", "Switch to candidate")
                    : t("Zur Firmenansicht", "Switch to employer")}
                </button>
              )}
              <a href="/api/export/">{t("Daten exportieren", "Export data")}</a>
              <div className="row">
                {themeButtons}
                <button
                  onClick={() =>
                    run(async () => {
                      await api("me/", {});
                      location.reload();
                    })
                  }
                >
                  {t("Abmelden", "Sign out")}
                </button>
              </div>
            </section>
          )}
          {employer && page === "feed" && (
            <section className="workspace">
              <h1>{t("Deine Stellen", "Your jobs")}</h1>
              {!companies.some((c) => c.approved) ? (
                <button onClick={() => go("profile")}>
                  {t("Firma verifizieren", "Verify company")}
                  <ArrowUpRight />
                </button>
              ) : (
                <form
                  className="grid"
                  onSubmit={(e) => {
                    let { video, salary, question, q2, q3, benefit, ...d } =
                      fields(e);
                    for (const k of Object.keys(d)) if (!d[k]) delete d[k];
                    for (const key of ["publish", "expires"])
                      if (d[key]) d[key] = new Date(d[key]).toISOString();
                    run(async () => {
                      await api("jobs/", {
                        ...d,
                        salary: salary || null,
                        questions: [question, q2, q3].filter(Boolean),
                        benefits: benefit
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean),
                        videos: video ? [video] : [],
                      });
                      await load();
                      tell(t("Veröffentlicht", "Published"));
                    });
                  }}
                >
                  <label>
                    {t("Firma", "Company")}
                    <select name="company">
                      {companies
                        .filter((c) => c.approved)
                        .map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    Job
                    <input name="title" required />
                  </label>
                  <label>
                    {t("Ort", "City")}
                    <input name="city" required />
                  </label>
                  <label>
                    {t("Land", "Country")}
                    <select name="country">
                      <option>DE</option>
                      <option>AT</option>
                      <option>CH</option>
                    </select>
                  </label>
                  <label>
                    {t("Arbeitsmodell", "Employment")}
                    <select name="employment">{options}</select>
                  </label>
                  <label>
                    {t("Bruttogehalt", "Gross salary")}
                    <input name="salary" type="number" min="0" />
                  </label>
                  <label>
                    {t("Währung", "Currency")}
                    <select name="currency">
                      <option>EUR</option>
                      <option>CHF</option>
                    </select>
                  </label>
                  <label>
                    Video
                    <select name="video">
                      <option value="">{t("Ohne Video", "No video")}</option>
                      {assets
                        .filter((a) => a.kind === "job" && a.approved)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.id.slice(0, 6)}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    {t("Beschreibung", "Description")}
                    <textarea required name="description" />
                  </label>
                  <label>
                    {t("Frage (optional)", "Question (optional)")}
                    <input name="question" />
                  </label>
                  <SearchFields en={en} publish />
                  <button className="primary" disabled={busy}>
                    {t("Veröffentlichen", "Publish")}
                  </button>
                </form>
              )}
              {jobs.map((j) => (
                <div className="tile" key={j.id}>
                  <span>
                    {j.title} · {j.city}
                  </span>
                  <Pipeline id={j.id} en={en} />
                </div>
              ))}
            </section>
          )}
          {page === "inbox" && (
            <section className="workspace">
              <h1>
                {t("Bewerbungen", "Applications")} · {apps.length}
              </h1>
              <a href="/api/calendar/?download=ics">
                {t("Termine exportieren", "Export calendar")} · ICS
              </a>
              {employer ? (
                <form
                  onSubmit={(e) => setSkill(fields(e).skill)}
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
              {apps.map((a) => {
                let base = "applications/" + a.id + "/";
                const action = (path: string, data = {}) =>
                  run(async () => {
                    await api(base + path + "/", data);
                    await inbox();
                  });
                return (
                  <section className="card" key={a.id}>
                    <small>
                      {a.company} /{" "}
                      {en ? a.status : status[a.status] || a.status}
                    </small>
                    <h2>{a.job}</h2>
                    <p>
                      {a.anonymous ? "Anonymous" : a.profile.email} ·{" "}
                      {a.profile.profession}
                    </p>
                    <p>
                      {a.message} {a.answers.join(" · ")}
                    </p>
                    {employer && !a.anonymous && a.status !== "withdrawn" && (
                      <a href={"/api/" + base + "export/"}>
                        {t("Bewerbung exportieren", "Export application")}
                      </a>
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
                      {!["withdrawn", "hired", "rejected"].includes(a.status) &&
                        (employer ? (
                          ["shortlist", "match", "rejected"].map((v) => (
                            <button key={v} onClick={() => action(v)}>
                              {en ? v : status[v]}
                            </button>
                          ))
                        ) : (
                          <>
                            {a.anonymous && (
                              <button
                                onClick={() =>
                                  action("reveal", { consent: true })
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
                            .map((h) =>
                              en ? h.status : status[h.status] || h.status,
                            )
                            .join(" → ")}
                        </p>
                        {messages.map((m) => (
                          <p className={m.mine ? "mine" : ""} key={m.id}>
                            {m.kind === "note" ? "🔒 " : ""}
                            {m.text}{" "}
                            {m.starts && new Date(m.starts).toLocaleString()}{" "}
                            {m.starts && !m.accepted && !m.mine && (
                              <button
                                onClick={() =>
                                  action("messages", { accept: m.id })
                                }
                              >
                                {t("Annehmen", "Accept")}
                              </button>
                            )}
                          </p>
                        ))}
                        <form
                          onSubmit={(e) => {
                            let { starts, ...d } = fields(e);
                            e.currentTarget.reset();
                            action("messages", {
                              ...d,
                              starts: starts
                                ? new Date(starts).toISOString()
                                : null,
                            });
                          }}
                        >
                          <input aria-label="Message" required name="text" />
                          <select name="kind" aria-label="Type">
                            <option value="chat">Chat</option>
                            <option value="interview">Interview</option>
                            {employer && (
                              <option value="note">
                                {t("Interne Notiz", "Private note")}
                              </option>
                            )}
                          </select>
                          <input
                            name="starts"
                            aria-label="Interview"
                            type="datetime-local"
                          />
                          <button className="primary">
                            {t("Senden", "Send")}
                          </button>
                        </form>
                      </>
                    )}
                  </section>
                );
              })}
            </section>
          )}
        </>
      )}
    </main>
  );
}
