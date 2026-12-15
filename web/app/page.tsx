"use client";
import { PasswordField } from "./PasswordField";
import { displayName } from "./display";
import { Heading, Skeleton } from "./surfaces";
import { Building2, Search, Play, RefreshCw, UploadCloud, FileText, Image as ImageIcon, Film, Shield, Trash2, Download } from "lucide-react";
import { Production } from "./Production";
import { AtsConnection } from "./AtsConnection";
import { StoryStudio } from "./StoryStudio";
import { Federation } from "./Federation";
import { ProviderLogin, redeemProviderReturn } from "./ProviderLogin";
import { useEffect, useRef, useState, FormEvent } from "react";
import {
  ArrowUpRight,
  Bookmark,
  BriefcaseBusiness,
  ChevronDown,
  ChevronUp,
  Compass,
  UsersRound,
  Heart,
  List,
  MapPin,
  Moon,
  Sun,
  UserRound,
  LogOut,
  Share2,
  FolderPlus,
  Verified,
  Send,
  Plus,
  Clapperboard,
} from "lucide-react";
import { api, Job, Profile, Company, Asset } from "./api";
import { SearchFields, ProfileFields } from "./controls";
import { Inbox, localInstant } from "./inbox";
import { Vacancies, CompanyEditor } from "./employer";
import { CompanyOverview } from "./CompanyOverview";
import { Shifts } from "./Shifts";
import { Mailbox } from "./mailbox";
import { LegalLinks, PolicyUpdate } from "./legalLinks";
import { Assistant } from "./Assistant";
import { Studio } from "./Studio";
import { Account } from "./Account";
import { Community } from "./Community";
import { Billing } from "./Billing";
import JobMap from "./JobMap";
import { Reel } from "./reel";
import { PresentationDemo, Clip, IntroductionPreview, PrivateVideoPreview, checkLocalVideo } from "./video";
import { Salaries } from "./Salaries";
const fields = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return Object.fromEntries(new FormData(e.currentTarget)) as Record<
    string,
    string
  >;
};
export default function Home() {
  const [en, language] = useState(false),
    [light, theme] = useState(false),
    [localSignup, allowLocal] = useState(false),

    [resetSearch,clearSearch]=useState(0),
    [recent,remember]=useState<string[]>([]),
    [register, signUp] = useState(false),
    [role, choose] = useState("candidate");
  const [me, identify] = useState<Profile>(),
    [jobs, setJobs] = useState<Job[]>([]),
    [companies, setCompanies] = useState<Company[]>([]),
    [assets, setAssets] = useState<Asset[]>([]);
  const [page, go] = useState("feed"),
    [mode, filter] = useState("for-you"),
    [query, search] = useState(""),
    [index, move] = useState(0),
    [details, show] = useState(false),
    [apply, confirm] = useState(false),
    [anonymous, hide] = useState(false);
  const [notice, tell] = useState(""),
    [busy, wait] = useState(false);
  const t = (de: string, eng: string) => (en ? eng : de),
    employer = me?.role === "employer",
    job = jobs[index],
    selection = useRef<number | undefined>(undefined),
    revision = useRef(0);
  const [loading, setLoading] = useState(true),
    [folders, setFolders] = useState<string[]>([]),
    [clipIndex, chooseClip] = useState(0);
  const [started, ready] = useState(false);
  const [storyboard, setStoryboard] = useState("");
  const [vacancyDraft, setVacancyDraft] = useState<{company:number;text:string}>();
  const [officeCompany, selectOfficeCompany] = useState<number>();
  const [applicationDraft, setApplicationDraft] = useState<{job:number;text:string}>();
  const loadKey = JSON.stringify([
    mode,
    query,
    me?.city,
    me?.profession,
    me?.employment,
  ]);
  const lastKey = useRef("");
  const focusIndex = useRef(0);
  selection.current = job?.id;
  focusIndex.current = index;
  useEffect(() => {
    chooseClip(0);
  }, [job?.id]);
  function clearLink() {
    if (location.hash.startsWith("#job="))
      history.replaceState(null, "", location.pathname);
  }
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
  const actionLock = useRef(false);
  async function run(fn: () => Promise<void>) {
    if (actionLock.current) return;
    actionLock.current=true;
    wait(true);
    tell("");
    try {
      await fn();
    } catch (err) {
      tell((err as Error).message);
    } finally {
      actionLock.current=false;
      wait(false);
    }
  }
  const refresh = async () => identify(await api<Profile>("me/"));
  async function load() {
    const request = ++revision.current;
    const reset = lastKey.current !== loadKey;
    if (reset) setLoading(true);
    try {
      const rows = await api<Job[]>("jobs/?mode=" + mode + "&sponsor_labels=1&presentation_showcase=1&" + query);
      if (request !== revision.current) return;
      const pos = rows.findIndex((j) => j.id === selection.current);
      const target = reset
        ? 0
        : pos >= 0
          ? pos
          : Math.max(0, Math.min(focusIndex.current, rows.length - 1));
      if (selection.current !== rows[target]?.id) {
        show(query.startsWith("job="));
        confirm(false);
      }
      setJobs(rows);
      move(target);
      lastKey.current = loadKey;
      if (mode === "saved") {
        const names = await api<string[]>("folders/");
        if (request === revision.current) setFolders(names);
      }
    } catch (error) {
      if (request === revision.current) {
        setJobs([]);
        tell(t("Laden fehlgeschlagen", "Unable to load jobs"));
      }
    } finally {
      if (request === revision.current) setLoading(false);
    }
  }
  const files = async () => setAssets(await api<Asset[]>("assets/"));
  useEffect(() => {
    void redeemProviderReturn().then((done) => {
      if (done) location.reload();
    }).catch(() => tell(localStorage.lang === "en"
      ? "Sign-in failed. Link Apple or Google from your VideoJob account first."
      : "Anmeldung fehlgeschlagen. Verbinde Apple oder Google zuerst in deinem VideoJob-Konto."));
  }, []);
  useEffect(() => {
    language(localStorage.lang === "en");
    theme(localStorage.theme === "light");
    const followLink = () => {
      if(/^#chat=[1-9]\d{0,14}$/.test(location.hash)){go("inbox");return}
      if (location.hash === "#delete-account") {
        go("erase");
        return;
      }
      const match = location.hash.match(/^#job=([1-9]\d{0,15})$/);
      if (match) {
        search("job=" + match[1]);
        filter("for-you");
        go("feed");
        confirm(false);
      }
    };
    followLink();
    window.addEventListener("hashchange", followLink);
    refresh()
      .catch(() => {})
      .finally(() => ready(true));
    return () => window.removeEventListener("hashchange", followLink);
  }, []);
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "de";
  }, [en]);
  useEffect(() => {
    if (!me) return;
    load();
    return () => {revision.current++}
  }, [me, mode, query]);
  useEffect(()=>{
    if(!me)return;
    let live=true;
    if (employer)
      api<Company[]>("companies/")
        .then(rows=>{if(live)setCompanies(rows)})
        .catch(() => {if(live)setCompanies([])});
    api<Asset[]>("assets/").then(rows=>{if(live)setAssets(rows)}).catch(()=>{if(live)setAssets([])});
    return ()=>{live=false};
  },[me,employer]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => tell(""), 5500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (job && page === "feed" && !employer) {
      api("jobs/" + job.id + "/view/", {}).catch(() => {});
    }
  }, [job?.id, page]);
  function next(n: number) {
    if (busy || apply || loading) return;
    move((i) => Math.max(0, Math.min(jobs.length - 1, i + n)));
    show(false);
  }
  function signal(action: string, enabled = true, folder?: string) {
    run(async () => {
      await api("jobs/" + job.id + "/" + action + "/", { enabled, folder });
      if (action === "skip" || action === "disinterest") {
        show(false);
      }
      await load();
    });
  }
  function send(d: Record<string, string> = {}, instant = false) {
    run(async () => {
      const receipt = await api<{ id:number; status: string }>("jobs/" + job.id + "/apply/", {
        instant,
        consent: true,
        anonymous: !!d.anonymous,
        share_identity: instant || !!d.identity,
        message: d.message || "",
        answers: job.questions.map((_, i) => d["q" + i]),
        documents: [d.cv, d.photo, d.certificate, d.intro].filter(Boolean),
      });
      confirm(false);
      setApplicationDraft(undefined);
      show(false);
      await load();
      if(receipt.status==="match"){
        location.hash="chat="+receipt.id;
      } else tell(t("Bewerbung gesendet", "Application sent"));
    });
  }
  function request() {
    if (busy || loading || apply) return;
    if (job?.presentation_application) {
      change("inbox");
      location.hash = "chat=" + job.presentation_application;
      return;
    }
    setApplicationDraft(undefined);
    if (!me?.profession || !me.city) {
      go("profile");
      tell(t("Beruf und Ort ergänzen", "Add profession and city"));
      return;
    }
    if (
      me.visibility === "visible" &&
      me.preferences.instant === true &&
      !job.questions.length
    )
      send({}, true);
    else {
      hide(me.visibility === "anonymous" && job.questions.length === 0);
      confirm(true);
    }
  }
  const change = (p: string) => {
    go(p);
    window.scrollTo(0, 0);
    show(false);
    confirm(false);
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
      change(page === "erase" || page==="inbox" ? page : "feed");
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
  const demo = me?.email?.endsWith("@vj-praesentation.invalid");
  const profilePhoto = assets.find(a=>a.kind==="photo" && a.approved && a.state==="ready");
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
  function fileLabel(a:Asset){
    const labels:Record<string,string>={photo:t("Profilfoto","Profile photo"),certificate:t("Zeugnis","Certificate"),job:t("Jobvideo","Job clip"),intro:t("Vorstellung","Introduction"),logo:"Logo",cv:"CV"}
    return (labels[a.kind]||t("Datei","File"))+" "+(1+assets.filter(x=>x.kind===a.kind).findIndex(x=>x.id===a.id))+(a.created?" · "+new Date(a.created).toLocaleString(en?"en-GB":"de-DE",{dateStyle:"short",timeStyle:"short"}):"")
  }
  const completeness=me?[me.profession,me.city,me.preferences.skills?.length,me.preferences.languages?.length,me.preferences.cv?.trim()].filter(Boolean).length:0
  function upload(kind: string) {
    const image = kind === "photo" || kind === "logo";
    const video = kind === "job" || kind === "intro";
    const entries = assets.filter(a => a.kind === kind);
    const FileIcon = image ? ImageIcon : video ? Film : FileText;
    if (sandbox) return null;
    return (
      <section className="profileMedia">
        <div className="mediaHeading"><FileIcon size={20} aria-hidden/><h3>
          {kind === "job"
            ? t("Jobvideo · bis 3 Min.", "Job clip · up to 3 min")
            : kind === "intro"
              ? t("Vorstellungsvideo · bis 90 Sek.", "Introduction video · up to 90 sec")
            : image
              ? (kind === "photo" ? t("Profilfoto", "Profile photo") : "Logo") +
                " · JPEG / PNG · 4 MiB"
              : kind === "certificate"
                ? t("Zeugnis", "Certificate")
                : kind.toUpperCase()}
          </h3><span className="mediaCount">{entries.length}</span><button type="button" className="mediaRefresh" disabled={busy} onClick={() => files()} aria-label={t("Aktualisieren", "Refresh")} title={t("Aktualisieren", "Refresh")}><RefreshCw size={16}/></button></div>
        <label className="mediaUpload">
          <UploadCloud size={23} aria-hidden/><span><strong>{t("Datei auswählen", "Choose a file")}</strong><small>{image ? "JPEG / PNG · 4 MiB" : video ? "MP4 · 100 MiB" : "PDF · 10 MiB"}</small></span>
          <input
            aria-label={kind === "intro" ? t("Vorstellungsvideo · bis 90 Sek.", "Introduction video · up to 90 sec") : kind === "job" ? t("Jobvideo · bis 3 Min.", "Job clip · up to 3 min") : kind === "photo" ? t("Profilfoto", "Profile photo") : kind === "certificate" ? t("Zeugnis", "Certificate") : kind.toUpperCase()}
            type="file"
            accept={
              image
                ? "image/jpeg,image/png"
                : kind === "job" || kind === "intro"
                  ? "video/*"
                  : "application/pdf"
            }
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file)
                run(async () => {
                  const video=kind==="intro"||kind==="job";
                  const limit=image?4:video?100:10;
                  if(!file.size||file.size>limit*1024*1024)throw Error(t("Dateigröße prüfen. Maximum ","Check file size. Maximum ")+limit+" MiB");
                  if(video)await checkLocalVideo(file,kind==="intro"?90:180,en);
                  tell(t("Datei wird hochgeladen…","Uploading file…"));
                  const form = new FormData();
                  form.append("file", file);
                  form.append("kind", kind);
                  await api("assets/", form);
                  tell(t("Hochgeladen. Die Datei wird geprüft.","Uploaded. Your file is under review."));
                  await files();
                });
            }}
          />
        </label>
        {!entries.length && <p className="mediaEmpty">{t("Noch keine Dateien", "No files yet")}</p>}
        <div className="mediaItems">{entries.map((a) => (
            <div className="mediaItem" key={a.id}>
              <div className="mediaThumb">
              {image && a.state === "ready" && (
                <img
                  alt={kind}
                  src={"/api/assets/" + a.id + "/image.jpg"}
                  width={80}
                />
              )}
              {!(image && a.state === "ready") && <FileIcon size={25} aria-hidden/>}
              </div><div className="mediaInfo"><strong>{fileLabel(a)}</strong><span className="mediaStatus" data-approved={a.approved && a.state === "ready"}>{({ready:a.approved?t("Freigegeben","Approved"):t("In Prüfung","Under review"),queued:t("Wartet","Queued"),processing:t("Wird verarbeitet","Processing"),held:t("Zurückgehalten","On hold"),quarantine:t("Gesperrt","Blocked")} as Record<string,string>)[a.state]||t("In Prüfung","Under review")}</span>
              </div>
              {video && a.state==="ready" && a.approved && <div className="mediaPreview">{kind === "intro" ? <IntroductionPreview id={a.id} en={en}/> : <PrivateVideoPreview id={a.id} en={en} label={t("Vorschau", "Preview")} />}</div>}
              {a.moderation_note&&<p>{t("Prüfentscheidung","Review decision")} · {a.moderation_note === "recruitment_payment_request"
                ? t("Mögliche Zahlungsaufforderung erkannt. Du kannst eine Prüfung beantragen.", "Possible payment solicitation detected. You can request a review.")
                : a.moderation_note}</p>}
              {a.state==="held"&&a.appeal&&<p>{t("Einspruch eingereicht","Appeal submitted")}</p>}
              {a.state==="held"&&!a.appeal&&<button onClick={()=>{
                const reason=window.prompt(t("Begründung des Einspruchs (max. 1000 Zeichen)","Appeal reason (max 1000 characters)"));
                if(reason?.trim()&&reason.length<=1000&&window.confirm(t("Die Datei bleibt bis zur Entscheidung gesperrt. Einspruch senden?","The file remains blocked until review. Submit appeal?")))
                  run(async()=>{await api("assets/"+a.id+"/appeal/",{reason:reason.trim(),consent:true});await files();});
              }}>{t("Einspruch einreichen","Submit appeal")}</button>}
              <div className="mediaActions">{a.approved && (
                <button
                  onClick={() =>
                    run(async () => {
                      await api("assets/" + a.id + "/approve/", {
                        consent: false,
                      });
                      await files();
                      if (kind === "logo")
                        setCompanies(await api<Company[]>("companies/"));
                    })
                  }
                >
                  {t("Widerrufen", "Revoke")}
                </button>
              )}
              <button className="mediaDelete"
                onClick={() => {
                  if (
                    window.confirm(
                      t(
                        "Datei endgültig löschen?",
                        "Delete this file permanently?",
                      ),
                    )
                  )
                    run(async () => {
                      await api(
                        "assets/" + a.id + "/approve/",
                        undefined,
                        "DELETE",
                      );
                      await files();
                      if (kind === "logo")
                        setCompanies(await api<Company[]>("companies/"));
                    });
                }}
              >
                <Trash2 size={15} aria-hidden/>{t("Löschen", "Delete")}
              </button>{" "}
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
            </div>
          ))}</div>
      </section>
    );
  }
  return (
    <PresentationDemo.Provider value={!!demo}>
    <main className={light ? "light" : ""}>
      {notice && <output role="status">{notice}</output>}
      {!started ? (
        <div className="splash" role="status">
          {brand}
        </div>
      ) : !me ? (
        <div className="gate">
          {logo}
          <section className="intro">
            <small>DE &nbsp;•&nbsp; AT &nbsp;•&nbsp; CH</small>
            <h1>
              {t("Dein Job.", "Your job.")}
              <br />
              {t("In Bewegung.", "In motion.")}
            </h1>
            <div className="orbit" aria-hidden><Play fill="currentColor" />
              <i />
              <i />
              <i />
            </div>
          </section>
          <section className="entry">
            {sandbox ? (
              <>
                <div className="previewTag">{t("Private Vorschau", "Private preview")}</div>
                <h2>{t("Wie möchtest du starten?", "How would you like to start?")}</h2>
                <p>
                  {t(
                    "Nutze nur fiktive Daten. Du kannst die Rolle später im Profil wechseln.",
                    "Use fictional details only. You can switch roles later in your profile.",
                  )}
                </p>
                <div className="stack rolePicker">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => enter("candidate")}
                  >
                    <Search aria-hidden />{t("Ich suche Arbeit", "I want a job")}
                    <ArrowUpRight />
                  </button>
                  <button onClick={() => enter("employer")}>
                    <Building2 aria-hidden />{t("Ich suche Personal", "I’m hiring")}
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
                {localSignup && <p>
                  {t(
                    "Testumgebung · Nur fiktive Daten verwenden.",
                    "Sandbox · Synthetic information only.",
                  )}
                </p>}
                {page === "erase" && (
                  <p>{t("Melde dich an, um dein Konto zu löschen.", "Sign in to delete your account.")}</p>
                )}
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
                    {t("E-Mail","Email")}
                    <input
                      type="email"
                      name="email"
                      required
                      autoComplete="email"
                    />
                  </label>
                  <PasswordField en={en} label={t("Passwort", "Password")}
                      name="password"
                      minLength={8}
                      required
                      autoComplete={
                        register ? "new-password" : "current-password"
                      }
                    />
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
                {!register && <Federation en={en} login={refresh} />}
                {!register && <ProviderLogin en={en} />}
                <Mailbox
                  en={en}
                  local={() => allowLocal(true)}
                  onVerified={refresh}
                  notify={tell}
                />
                {localSignup && (
                  <button onClick={() => {signUp(!register)}}>
                    {register
                      ? t("Zur Anmeldung", "Back to sign in")
                      : t("Neu registrieren", "Register")}
                  </button>
                )}
              </>
            )}
            <LegalLinks en={en} />
          </section>
        </div>
      ) : (
        <>
          <nav aria-label={t("Hauptnavigation", "Main navigation")}>
            {brand}
            {demo && <span className="demoFlag">{t("Demo · Fiktive Daten","Demo · Fictional data")}</span>}
            {[
              [
                "feed",
                employer ? t("Stellen", "Jobs") : t("Entdecken", "Discover"),
                Compass,
              ],
              ...(employer ? [] : [["list", t("Suche", "Search"), List]]),
              ["community", "Community", UsersRound],
              ["inbox", t("Bewerbungen", "Applications"), BriefcaseBusiness],
              [
                "profile",
                employer ? t("Firma", "Company") : t("Profil", "Profile"),
                UserRound,
              ],
            ].map(([p, label, Icon]) => (
              <button
                key={String(p)}
                aria-current={page === p ? "page" : undefined}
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
                  ["nearby", t("In der Nähe", "Nearby")],
                  ["trending", t("Im Trend", "Trending")],
                  ["saved", t("Merkliste", "Saved")],
                ].map(([v, label]) => (
                  <button
                    key={v}
                    aria-pressed={mode === v}
                    onClick={() => {
                      clearLink();
                      search("");
                      filter(v);
                      show(false);
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {mode === "saved" &&
                (folders.length > 0 || query.startsWith("folder=")) && (
                  <select
                    className="folders"
                    aria-label={t("Ordner", "Folder")}
                    value={new URLSearchParams(query).get("folder") || ""}
                    onChange={(e) =>
                      search(
                        e.target.value
                          ? "folder=" + encodeURIComponent(e.target.value)
                          : "",
                      )
                    }
                  >
                    <option value="">{t("Alle Ordner", "All folders")}</option>
                    {folders.map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                )}
              {loading ? (
                <section className="empty loadingReel">
                  <Skeleton label={t("Stellen werden geladen…", "Loading jobs…")} />
                </section>
              ) : job ? (
                <Reel
                  en={en}
                  id={job.id}
                  disabled={busy || apply}
                  details={details}
                  next={next}
                  close={() => show(false)}
                  apply={request}
                  skip={() => signal("skip")}
                >
                  {job.videos.length ? (
                    <Clip
                      job={job.id}
                      id={job.videos[clipIndex] || job.videos[0]}
                      next={jobs[index + 1]?.videos[0]}
                      en={en}
                      covered={apply || details}
                    />
                  ) : (
                    <div className="art" aria-hidden>
                      {job.organization.name.slice(0, 2)}
                    </div>
                  )}
                  <div
                    className="position"
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    <span>{String(index + 1).padStart(2, "0")}</span> /{" "}
                    {String(jobs.length).padStart(2, "0")}
                  </div>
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
                    <button
                      aria-label={t("Stelle teilen", "Share job")}
                      onClick={() =>
                        run(async () => {
                          const url = location.origin + "/#job=" + job.id;
                          if (navigator.share) {
                            try {
                              await navigator.share({ title: job.title, url });
                            } catch (err) {
                              if ((err as Error).name !== "AbortError")
                                throw err;
                            }
                          } else {
                            await navigator.clipboard.writeText(url);
                            tell(t("Link kopiert", "Link copied"));
                          }
                        })
                      }
                    >
                      <Share2 />
                    </button>
                  </div>
                  <div className="info" key={job.id}>
                    <span className="eyebrow">
                      {displayName(job.organization.name)} {job.organization.approved && <Verified size={17} />}
                    </span>
                    <h2 aria-live="polite">
                      <button
                        aria-expanded={details}
                        onClick={() => show(!details)}
                      >
                        {job.sponsored && t("Anzeige · ", "Sponsored · ")}
                        {displayName(job.title)}
                      </button>
                    </h2>
                    <div className="meta">
                      <MapPin size={16} />
                      {job.city}, {job.country} · {kinds[job.employment]}
                    </div>
                    {job.salary != null && (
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
                        {job.videos.length > 1 && (
                          <div className="row">
                            {job.videos.map((id, i) => (
                              <button
                                key={id}
                                aria-pressed={i === clipIndex}
                                onClick={() => chooseClip(i)}
                              >
                                Clip {i + 1}
                              </button>
                            ))}
                          </div>
                        )}
                        <p>{job.description}</p>
                        {!!job.match_reasons?.length && <div>
                          <strong>{t("Warum diese Stelle?", "Why this vacancy?")}</strong>
                          <div className="row">{job.match_reasons.map((reason) => <span className="skill" key={reason}>{({
                            occupation: t("Wunschberuf", "Preferred role"), location: t("Gewünschter Arbeitsort", "Preferred location"),
                            pay: t("Gehaltswunsch", "Pay preference"), schedule: t("Arbeitsmodell", "Work preference"),
                          } as Record<string, string>)[reason]}</span>)}</div>
                        </div>}
                        <Salaries key={job.id} job={job} en={en}/>
                        {job.benefits.length > 0 && (
                          <p>{job.benefits.join(" · ")}</p>
                        )}
                        <form
                          className="folderEdit"
                          onSubmit={(e) => {
                            const folder = fields(e).folder;
                            signal("save", true, folder);
                          }}
                        >
                          <input
                            aria-label={t(
                              "In Ordner speichern",
                              "Save to folder",
                            )}
                            name="folder"
                            maxLength={60}
                            placeholder={t("Ordnername", "Folder name")}
                            defaultValue={job.folder}
                          />
                          <button
                            aria-label={t("Ordner speichern", "Save folder")}
                          >
                            <FolderPlus />
                          </button>
                        </form>
                        {job.organization.logo && (
                          <img
                            width={72}
                            alt={displayName(job.organization.name)}
                            src={
                              "/api/assets/" +
                              job.organization.logo +
                              "/image.jpg"
                            }
                          />
                        )}
                        {job.organization.premium && (
                          <strong>{t("Premium-Unternehmensprofil", "Premium company profile")}</strong>
                        )}
                        <p>{job.organization.description}</p>
                        <p>{job.organization.benefits.join(" · ")}</p>
                        <CompanyOverview key={job.company} company={job.company} en={en} />
                        <Shifts key={"shifts:"+job.id} job={job.id} en={en} employer={false}/>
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
                        <button onClick={() => signal("disinterest")}>
                          {t("Kein Interesse", "Not interested")}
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
                        {job.presentation_application ? t("Bewerbung ansehen", "View application") : t("Bewerben", "Apply")}
                        <ArrowUpRight />
                      </button>
                      <button
                        aria-expanded={details}
                        onClick={() => show(!details)}
                      >
                        {details ? t("Schließen", "Close") : "Details"}
                      </button>
                    </div>
                  </div>
                </Reel>
              ) : (
                <section className="empty">
                  <Clapperboard />
                  <h2>
                    {query.startsWith("job=")
                      ? t("Stelle nicht verfügbar", "Job unavailable")
                      : mode === "saved"
                        ? t("Keine gespeicherten Stellen", "No saved jobs")
                        : mode === "following"
                          ? t(
                              "Keine Stellen von gefolgten Firmen",
                              "No jobs from companies you follow",
                            )
                          : t("Keine weiteren Treffer", "No more results")}
                  </h2>
                  <button
                    onClick={() => {
                      clearLink();
                      search("");
                      filter("for-you");
                      if (!query && mode === "for-you") load();
                    }}
                  >
                    <RefreshCw aria-hidden />{t("Aktualisieren", "Refresh")}
                  </button>
                </section>
              )}
              <div className="step">
                <button
                  aria-label={t("Vorherige Stelle", "Previous job")}
                  disabled={!index}
                  onClick={() => next(-1)}
                >
                  <ChevronUp />
                </button>

                <button
                  aria-label={t("Nächste Stelle", "Next job")}
                  disabled={index >= jobs.length - 1}
                  onClick={() => next(1)}
                >
                  <ChevronDown />
                </button>
              </div>
            </section>
          ) : null}
          {apply && job && (
            <dialog
              className="overlay"
              ref={(el) => {
                if (el && !el.open) el.showModal();
              }}
              onCancel={() => {confirm(false);setApplicationDraft(undefined);}}
              aria-label={displayName(job.title)}
            >
              <section>
                {notice && <p role="alert">{notice}</p>}
                <h2>{displayName(job.title)}</h2>
                <p>{displayName(job.organization.name)}</p>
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
                      {me.visibility === "anonymous" && (
                        <label>
                          <input type="checkbox" required name="identity" />
                          {t(
                            "Für diese Bewerbung meine Identität freigeben",
                            "Share my identity for this application",
                          )}
                        </label>
                      )}
                      <textarea
                        name="message"
                        aria-label={t("Nachricht","Message")}
                        defaultValue={applicationDraft?.job===job.id?applicationDraft.text:""}
                        maxLength={1500}
                        placeholder={t(
                          "Nachricht (optional)",
                          "Message (optional)",
                        )}
                      />
                      {["photo", "certificate", "intro"].map((kind) => {
                        const choices = assets.filter(
                          (a) => a.kind === kind && a.approved,
                        );
                        if (!choices.length) return null;
                        return (
                          <label key={kind}>
                            {kind === "photo"
                              ? t("Profilfoto teilen", "Share profile photo")
                              : kind === "intro"
                                ? t("Vorstellungsvideo teilen", "Share introduction video")
                                : t("Zeugnis teilen", "Share certificate")}
                            <select name={kind}>
                              <option value="">
                                {t("Nicht teilen", "Do not share")}
                              </option>
                              {choices.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {fileLabel(a)}
                                </option>
                              ))}
                            </select>
                          </label>
                        );
                      })}
                      <select name="cv" aria-label="CV">
                        <option value="">
                          {t("Ohne Anhang", "No attachment")}
                        </option>
                        {assets
                          .filter((a) => a.kind === "cv" && a.approved)
                          .map((a) => (
                            <option key={a.id} value={a.id}>
                              {fileLabel(a)}
                            </option>
                          ))}
                      </select>
                    </>
                  )}
                  {job.questions.map((q, i) => (
                    <label key={i}>
                      {q}
                      <input required maxLength={500} name={"q" + i} />
                    </label>
                  ))}
                  <button className="primary" disabled={busy}>
                    {t("Jetzt absenden", "Send application")}
                    <Send />
                  </button>
                </form>
                <button onClick={() => {confirm(false);setApplicationDraft(undefined);}}>
                  {t("Abbrechen", "Cancel")}
                </button>
              </section>
            </dialog>
          )}
          {page === "community" && (
            <Community en={en} me={me} jobs={jobs} companies={companies} />
          )}
          {page === "list" && (
            <section className="workspace searchPage">
              <Heading icon={Search}>{t("Stellen suchen", "Find roles")}</Heading>
              <form
                className="grid" key={resetSearch}
                onSubmit={(e) => {
                  let d = fields(e);
                  clearLink();
                  filter(d.sort || "for-you");
                  delete d.sort;
                  if(d.q?.trim())remember(previous=>[d.q.trim(),...previous.filter(x=>x!==d.q.trim())].slice(0,5))
                  search(new URLSearchParams(d).toString());
                }}
              >
                <datalist id="recent-searches">{recent.map(q=><option key={q} value={q}/>)}</datalist>
                <input type="search" defaultValue={new URLSearchParams(query).get("q")||""} list="recent-searches" aria-label="Job" placeholder={t("Jobtitel oder Stichwort", "Job title or keyword")} name="q" />
                <input
                  name="city" defaultValue={new URLSearchParams(query).get("city")||""}
                  aria-label={t("Ort", "City")}
                  placeholder={t("Ort", "City")}
                />
                <SearchFields en={en} query={query} order={mode}>
                <select
                  name="employment" defaultValue={new URLSearchParams(query).get("employment")||""}
                  aria-label={t("Arbeitsmodell", "Type")}
                >
                  <option value="">{t("Alle Arbeitsmodelle", "All job types")}</option>
                  {options}
                </select>
                <label>
                  <input type="checkbox" name="remote" defaultChecked={new URLSearchParams(query).get("remote")==="true"} value="true" />
                  Remote
                </label>
                </SearchFields>
                <div className="searchActions">
                <button type="button" onClick={e=>{clearLink();search("");filter("for-you");clearSearch(n=>n+1);remember([])}}>{t("Zurücksetzen","Reset")}</button>
                <button className="primary"><Search aria-hidden />{t("Suchen", "Search")}</button>
                </div>
              </form>
              {!loading&&jobs.length>0&&<p role="status">{t("Angezeigte Stellen","Jobs shown")} · {jobs.length}</p>}
              {loading && <Skeleton label={t("Suche läuft", "Searching")} />}
              {!loading && !jobs.length && (
                <p role="status">
                  {t(
                    "Keine Treffer. Passe die Filter an.",
                    "No matches. Try changing the filters.",
                  )}
                </p>
              )}
              {!loading && jobs.length > 0 && (
                <JobMap
                  jobs={jobs}
                  en={en}
                  open={(i) => {
                    go("feed");
                    move(i);
                    show(true);
                  }}
                />
              )}
              {!loading && jobs.map((j, i) => (
                <button
                  className="tile"
                  key={j.id}
                  onClick={() => {
                    go("feed");
                    move(i);
                    show(true);
                  }}
                >
                  <span className="monogram" aria-hidden>{j.organization.logo ? <img width="42" height="42" src={"/api/assets/"+j.organization.logo+"/image.jpg"} alt=""/> : j.organization.name.slice(0, 2)}</span>
                  <span>
                    <strong>{j.sponsored && t("Anzeige · ", "Sponsored · ")}{displayName(j.title)}</strong>
                    <br />
                    {displayName(j.organization.name)} · {j.city} · {kinds[j.employment]}
                  </span>
                  <ArrowUpRight />
                </button>
              ))}
            </section>
          )}
          {page === "profile" && (
            <section className={"workspace profilePage " + (employer ? "organizationPage" : "candidateProfilePage")}>
              <Heading icon={employer ? Building2 : UserRound}>
                {employer
                  ? t("Organisation", "Organization")
                  : t("Mein Profil", "My profile")}
              </Heading>
              <p className="profileSubtitle">{employer ? t("Unternehmensprofil, Medien und Kontoeinstellungen verwalten.", "Manage your company profile, media and account settings.") : t("Profil, Bewerbungsunterlagen und Kontoeinstellungen verwalten.", "Manage your profile, application documents and account settings.")}</p>
              {!employer && (me.profession || me.city) && <div className="identity profileIdentity">
                {profilePhoto ? <img className="profileImage" width="56" height="56" alt={t("Profilfoto","Profile photo")} src={"/api/assets/"+profilePhoto.id+"/image.jpg"}/> : <span className="monogram" aria-hidden>{me.profession?.slice(0,2) || <UserRound />}</span>}
                <div><strong>{displayName([me.preferences.first_name,me.preferences.last_name].filter(Boolean).join(" ")) || me.profession}</strong><div>{me.preferences.first_name && me.profession ? me.profession+" · " : ""}{[me.city, kinds[me.employment]].filter(Boolean).join(" · ")}</div></div>
              </div>}
              {!employer&&<section className="progressProfile">
                <strong>{t("Dein Profil","Your profile")} · {completeness}/5</strong>
                <progress aria-label={t("Profilfortschritt","Profile completion")} value={completeness} max={5}/>
                <div>{t("Wunschberuf, Ort, Fähigkeiten, Sprachen und Lebenslauf","Role, location, skills, languages and CV")}</div>
                <div className="row"><button onClick={()=>document.querySelector<HTMLInputElement>('[name=profession]')?.focus()}>{t("Profil bearbeiten","Edit profile")}</button>
                <button onClick={()=>document.getElementById("profileFiles")?.scrollIntoView()}>{t("Meine Dateien","My files")}</button></div>
                {!!me.preferences.skills?.length&&<div className="row">{me.preferences.skills.map((skill,i)=><span className="skill" key={i}>{skill}</span>)}</div>}
              </section>}
              {employer && companies.map((c) => (
                    <CompanyEditor
                      key={c.id}
                      company={c}
                      logos={assets
                        .filter((a) => a.kind === "logo" && a.approved)
                        .map((a) => a.id)}
                      en={en}
                      refresh={(result) =>
                        setCompanies((previous) =>
                          previous.map((a) =>
                            a.id === result.id ? result : a,
                          ),
                        )
                      }
                    />
                  ))}
              <Assistant
                onStoryboard={!sandbox && employer ? setStoryboard : undefined}
                onVacancy={employer&&!sandbox?(id,text)=>{
                  if(!companies.some(c=>c.id===id&&c.approved))return tell(t("Unternehmen nicht verfügbar","Company unavailable"));
                  selectOfficeCompany(id);setVacancyDraft({company:id,text});change("feed");
                }:undefined}
                onApplication={!employer&&!sandbox?(id,text)=>{
                  const pos=jobs.findIndex(j=>j.id===id);
                  if(pos<0||!me.profession||!me.city)return tell(t("Stelle oder Profil prüfen","Check vacancy or profile"));
                  setApplicationDraft({job:id,text:text.slice(0,1500)});move(pos);go("feed");show(false);hide(false);confirm(true);
                }:undefined}
                me={me}
                en={en}
                jobs={jobs}
                companies={companies}
              />
              <div className="profileSectionHeading"><Shield size={19}/><h2>{t("Einstellungen und Zugriff", "Settings and access")}</h2></div>
              <Account
                key={"account:" + me.email + me.role}
                me={me}
                en={en}
                companies={companies}
                sandbox={sandbox}
                refresh={refresh}
              />
              {employer && companies.map(c => <Production key={"production:" + c.id} company={c} en={en} />)}
              {employer && !sandbox && companies.filter(c => c.owner && c.approved).map(c => (
                <section key={"ats:" + c.id} className="card">
                  <h3>{c.name}</h3>
                  <AtsConnection company={c.id} en={en} />
                </section>
              ))}
              <Billing
                key={me.email + me.role}
                en={en}
                me={me}
                companies={companies}
              />
              {employer ? (
                <>
                  <details className="advanced" open={!companies.length}>
                    <summary>{t("Unternehmen hinzufügen","Add company")}</summary>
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
                  </details>
                  <div className="profileSectionHeading" id="profileFiles"><Film size={20}/><h2>{t("Medienbibliothek", "Media library")}</h2></div>
                  <div className="profileMediaGrid">{upload("logo")}{upload("job")}</div>
                  {!sandbox && (
                    <>
                      <Studio en={en} files={files} storyboard={storyboard} />
                      <StoryStudio en={en} refresh={files} storyboard={storyboard} />
                    </>
                  )}
                </>
              ) : (
                <>
                  <div className="profileSectionHeading"><UserRound size={20}/><h2>{t("Persönliche Angaben", "Personal details")}</h2></div>
                  <form className="profileDetailsForm"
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
                          if (key === "cities" || key === "interests")
                            preferences[key] = d[k]
                              .split(",")
                              .map((a) => a.trim())
                              .filter(Boolean);
                          else if (["salary", "maximum", "hours", "start", "years", "distance"].includes(key))
                            preferences[key] = d[k] || null;
                          else preferences[key] = d[k];
                          delete d[k];
                        }
                      run(async () => {
                        await api(
                          "me/",
                          {
                            ...d,
                            preferences: {
                              ...preferences,
                              instant: d.visibility === "visible" && !!instant,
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
                      <textarea
                        key={me.preferences.cv}
                        name="cv"
                        defaultValue={me.preferences.cv}
                      />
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
                  <div className="profileSectionHeading" id="profileFiles"><FileText size={20}/><h2>{t("Fotos, Videos und Dokumente","Photos, videos and documents")}</h2></div>
                  <div className="profileMediaGrid">{upload("photo")}{upload("intro")}{upload("cv")}{upload("certificate")}</div>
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
              <section className="profileAccountFooter">
              <div className="profileSectionHeading"><Shield size={19}/><h2>{t("Konto und Datenschutz","Account and privacy")}</h2></div>
              <a className="profileExport" href="/api/export/"><Download size={17}/>{t("Daten exportieren", "Export data")}</a>
              <LegalLinks en={en} />
              {!sandbox && <PolicyUpdate en={en} acceptedVersion={me.legal_version} refresh={refresh} />}
              <div className="row settingsRow">
                {themeButtons}
                <button
                  onClick={() =>
                    run(async () => {
                      await api("me/", {});
                      location.reload();
                    })
                  }
                >
                  <LogOut size={17}/>{t("Abmelden", "Sign out")}
                </button>
              </div>
              {!sandbox && <div className="profileDanger"><div><strong>{t("Konto löschen","Delete account")}</strong><p>{t("Dauerhafte Löschung des Kontos anfragen.","Request permanent deletion of your account.")}</p></div><button onClick={() => change("erase")}><Trash2 size={16}/>{t("Konto löschen", "Delete account")}</button></div>}
              </section>
            </section>
          )}
          {page === "erase" && !sandbox && (
            <section className="workspace">
              <h1>{t("Konto löschen", "Delete account")}</h1>
              <p>{t(
                "Diese Aktion ist endgültig. Wenn du eine Firma verwaltest, bearbeitet der Support deinen Antrag.",
                "This action is permanent. If you own a company account, support will review your request.",
              )}</p>
              <form className="stack" onSubmit={(event) => {
                const form = event.currentTarget;
                const data = fields(event);
                run(async () => {
                  try {
                    const result = await api<{ status: string } | undefined>("me/", {
                      password: data.password, consent: data.consent === "on",
                    }, "DELETE");
                    if (result?.status === "review_requested") {
                      tell(t("Dein Löschantrag ist beim Support eingegangen.", "Support received your deletion request."));
                    } else {
                      history.replaceState(null, "", "/");
                      location.reload();
                    }
                  } finally {
                    form.reset();
                  }
                });
              }}>
                <PasswordField en={en} label={t("Aktuelles Passwort", "Current password")} name="password"  autoComplete="current-password" maxLength={128} required />
                <label>
                  <input name="consent" type="checkbox" required />
                  {t("Ich bestätige die Kontolöschung.", "I confirm account deletion.")}
                </label>
                <button disabled={busy}>{t("Löschung bestätigen", "Confirm deletion")}</button>
              </form>
            </section>
          )}
          {employer && page === "feed" && (
            <section className="workspace jobsPage">
              <Heading icon={BriefcaseBusiness} action={companies.some(c => c.approved) &&
                <button className="primary jump" onClick={() => document.querySelector<HTMLInputElement>("#newRole input[name=title]")?.focus()}>
                  <Plus aria-hidden />{t("Stelle erstellen", "New role")}
                </button>}>{t("Deine Stellen", "Your jobs")}</Heading>
              <Vacancies jobs={jobs} companies={companies} videos={assets.filter(a=>a.kind==="job"&&a.approved&&a.state==="ready").map(a=>a.id)} en={en} refresh={load} />
              {!companies.some((c) => c.approved) ? (
                <button onClick={() => go("profile")}>
                  {t("Firma verifizieren", "Verify company")}
                  <ArrowUpRight />
                </button>
              ) : (
                <form id="newRole"
                  className="grid"
                  onSubmit={(e) => {
                    let { video, video2, video3, salary, question, q2, q3, benefit, ...d } =
                      fields(e);
                    for (const k of Object.keys(d)) if (!d[k]) delete d[k];
                    for (const key of ["publish", "expires"])
                      if (d[key]) {
                        const utc = localInstant(d[key]);
                        if (!utc)
                          return tell(
                            t(
                              "Ungültige oder mehrdeutige Ortszeit",
                              "Invalid or ambiguous local time",
                            ),
                          );
                        d[key] = utc;
                      }
                    run(async () => {
                      await api("jobs/", {
                        ...d,
                        salary: salary || null,
                        questions: [question, q2, q3].filter(Boolean),
                        benefits: benefit
                          .split(",")
                          .map((x) => x.trim())
                          .filter(Boolean),
                        videos: [video, video2, video3].filter(Boolean),
                      });
                      setVacancyDraft(undefined);
                      await load();
                      tell(t("Veröffentlicht", "Published"));
                    });
                  }}
                >
                  <h2>{t("Neue Stelle", "New vacancy")}</h2>
                  <label>
                    {t("Firma", "Company")}
                    <select name="company" value={officeCompany ?? companies.find((c) => c.approved)?.id ?? ""}
                      onChange={(event) => selectOfficeCompany(Number(event.target.value))}>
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
                    {t("Niederlassung", "Office")}
                    <select name="office" key={officeCompany}>
                      <option value="">{t("Wie Arbeitsort", "Same as job city")}</option>
                      {(companies.find((c) => c.id === officeCompany) ?? companies.find((c) => c.approved))?.locations.map(
                        (location) => <option key={location} value={location}>{location}</option>,
                      )}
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
                  {["video","video2","video3"].map((name,i)=><label key={name}>
                    {i===0?t("Hauptvideo","Primary video"):t("Weiteres Video","Additional video")+" "+i}
                    <select name={name}>
                      <option value="">{t("Ohne Video", "No video")}</option>
                      {assets.filter(a=>a.kind==="job"&&a.approved&&a.state==="ready").map(a=><option key={a.id} value={a.id}>{fileLabel(a)}</option>)}
                    </select>
                  </label>)}
                  <label>
                    {t("Beschreibung", "Description")}
                    <textarea required name="description" defaultValue={vacancyDraft?.text||""} />
                  </label>
                  <label>
                    {t("Frage (optional)", "Question (optional)")}
                    <input name="question" maxLength={200} />
                  </label>
                  <SearchFields en={en} publish />
                  <button className="primary" disabled={busy}>
                    {t("Veröffentlichen", "Publish")}
                  </button>
                </form>
              )}
            </section>
          )}
          {page === "inbox" && (
            <Inbox
              companies={companies}
              en={en}
              employer={employer}
              run={run}
              tell={tell}
            />
          )}
        </>
      )}
    </main>
    </PresentationDemo.Provider>
  );
}
