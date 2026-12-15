import { DemoIdentity } from "./Demo";
import { Federation } from "./Federation";
import { ProviderLogin } from "./ProviderLogin";
import { useState, useEffect } from "react";
import { api, Profile, Company } from "./api";

type Props = {
  me: Profile;
  en: boolean;
  companies: Company[];
  sandbox: boolean;
  refresh: () => Promise<void>;
};
type Privacy = {
  adult: boolean;
  daily: boolean;
  deadlines: boolean;
  application_mail: boolean | null;
  learning: boolean;
  visits: boolean;
  devices: number;
  blocked: Company[];
  activity: { action: string; created: string }[];
};
type CV = { id: number; title: string; body: string; approved: boolean };
type Team = {
  members: { id: number; user__email: string; offices?:string[]|null }[];
  pending: { id: number; created: string }[];
  token?: string;
};

export function Account({ en, me, companies, sandbox, refresh }: Props) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const candidate = me.role === "candidate";
  const [privacy, setPrivacy] = useState<Privacy>(),
    [requested,requestVersions]=useState(false),
    [versions, setVersions] = useState<CV[]>([]),
    [busy, wait] = useState(false),
    [error, tell] = useState("");
  const [employers, setEmployers] = useState<Pick<Company, 'id' | 'name'>[]>();
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    tell("");
    try {
      await fn();
    } catch {
      tell(
        t(
          "Aktion fehlgeschlagen. Prüfe deine Eingaben und Berechtigungen.",
          "Action failed. Check your entries and permissions.",
        ),
      );
    } finally {
      wait(false);
    }
  }
  async function load(data?: object) {
    setPrivacy(await api<Privacy>("privacy/", data));
  }
  function update(data?: object) {
    return run(async () => {
      setVersions(await api<CV[]>("cvs/", data));
      if (data) await refresh();
    });
  }
  // A read requested while a privacy change is settling must not be dropped.
  useEffect(()=>{
    if(requested&&!busy){
      requestVersions(false)
      void update()
    }
  },[requested,busy])
  return (
    <>
      <Support en={en} />
      {process.env.NODE_ENV === "development" && !sandbox && <DemoIdentity en={en} />}
      {!sandbox && me.adult && <ProviderLogin en={en} settings />}
      {candidate && !sandbox && <Federation en={en} />}
      {candidate && (
        <details
          className="hub"
          onToggle={(e) => {
            requestVersions(e.currentTarget.open);
          }}
        >
          <summary>
            {t("Private Lebenslaufversionen", "Private CV versions")}
          </summary>
          <p>
            {t(
              "Prüfe eine Version, bevor du sie ins Profil übernimmst. Bereits gesendete Bewerbungen bleiben unverändert.",
              "Review a version before using it on your profile. Past applications are unchanged.",
            )}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              await run(async () => {
                setVersions(
                  await api<CV[]>("cvs/", {
                    action: "create",
                    ...Object.fromEntries(new FormData(f)),
                  }),
                );
                f.reset();
              });
            }}
          >
            <label>
              {t("Versionsname", "Version name")}
              <input name="title" maxLength={80} required />
            </label>
            <label>
              {t("Lebenslauftext", "CV text")}
              <textarea name="body" maxLength={5000} required />
            </label>
            <button disabled={busy}>
              {t("Version anlegen", "Save version")}
            </button>
          </form>
          {versions.map((v) => (
            <details key={v.id}>
              <summary>{v.title}</summary>
              <pre>{v.body}</pre>
              <div className="row">
                {v.approved ? (
                  <button
                    disabled={busy || me.preferences.cv === v.body}
                    onClick={() =>
                      window.confirm(
                        t(
                          "Aktuellen Lebenslauf im Profil ersetzen?",
                          "Replace your current profile CV?",
                        ),
                      ) && update({ action: "use", id: v.id, consent: true })
                    }
                  >
                    {me.preferences.cv === v.body
                      ? t("Im Profil", "On profile")
                      : t("Ins Profil übernehmen", "Use on profile")}
                  </button>
                ) : (
                  <button
                    disabled={busy}
                    onClick={() =>
                      update({ action: "approve", id: v.id, consent: true })
                    }
                  >
                    {t(
                      "Geprüfte Version freigeben",
                      "Approve reviewed version",
                    )}
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() =>
                    window.confirm(
                      t(
                        "Version auch aus dem Profil entfernen?",
                        "Delete this version and any identical profile CV?",
                      ),
                    ) && update({ action: "delete", id: v.id })
                  }
                >
                  {t("Löschen", "Delete")}
                </button>
              </div>
            </details>
          ))}
        </details>
      )}
      <details
        className="hub"
        onToggle={(e) => {
          if (e.currentTarget.open) run(() => load());
        }}
      >
        <summary>
          {t("Datenschutz und Sitzungen", "Privacy and sessions")}
        </summary>
        {privacy && (
          <>
            <p>
              {t(
                "Mobilzugänge in den letzten 24 Stunden",
                "Mobile sessions in the last 24 hours",
              )}{" "}
              · {privacy.devices}
            </p>
            {candidate && privacy.adult && privacy.application_mail !== null &&
              privacy.application_mail !== undefined && (
                <label>
                  <input type="checkbox" checked={privacy.application_mail}
                    disabled={busy} onChange={(event) => {
                      const enabled = event.target.checked;
                      run(() => load({ action: "application_mail", enabled }));
                    }} />
                  {t("Bewerbungsupdates per E-Mail", "Application updates by email")}
                </label>
              )}
            {candidate &&
              privacy.adult &&
              (["daily", "visits", "deadlines", "learning"] as const).map(
                (action) => (
                  <label key={action}>
                    <input
                      type="checkbox"
                      checked={privacy[action]}
                      disabled={busy}
                      onChange={(e) => {
                        const enabled = e.target.checked;
                        run(async () => {
                          await load({ action, enabled });
                          if (action === "learning") await refresh();
                        });
                      }}
                    />
                    {action === "daily"
                      ? t("Tägliche Empfehlungen", "Daily recommendations")
                      : action === "learning"
                        ? t(
                            "Für dich nach Branchen anpassen. Verwendet Likes und übersprungene Stellen der letzten 30 Tage ab Aktivierung.",
                            "Adapt For you by industry using likes and skips from the last 30 days since activation.",
                          )
                        : action === "deadlines"
                          ? t(
                              "Bewerbungsfristen in der Community anzeigen (nächste 7 Tage)",
                              "Show saved job deadlines in Community (next 7 days)",
                            )
                          : t(
                              "Profilbesuche erfassen (Ausschalten löscht den Verlauf)",
                              "Record profile visits (turning off clears history)",
                            )}
                  </label>
                ),
              )}
            {candidate && (
              <>
                <form onSubmit={(event) => {
                  event.preventDefault();
                  const name = String(new FormData(event.currentTarget).get("company")).trim();
                  void run(async () => {
                    setEmployers(undefined);
                    setEmployers(await api("privacy/companies/", { q: name }));
                  });
                }}>
                  <label>
                    {t("Arbeitgebername", "Employer name")}
                    <input name="company" minLength={2} maxLength={100} required />
                  </label>
                  <button disabled={busy}>{t("Arbeitgeber suchen", "Find employer")}</button>
                </form>
                {employers?.length === 0 && <p role="status">{t("Keine Arbeitgeber gefunden", "No employers found")}</p>}
                {employers?.map((company) => (
                  <button key={company.id} disabled={busy} onClick={() => {
                    if (!window.confirm(t("Unternehmen blockieren?", "Block this company?") + " " + company.name)) return;
                    void run(async () => {
                      await api("companies/" + company.id + "/block/", { enabled: true });
                      setEmployers((current) => current?.filter((item) => item.id !== company.id));
                      await load();
                      await refresh();
                    });
                  }}>
                    {t("Blockieren", "Block")} · {company.name}
                  </button>
                ))}
              </>
            )}
            {privacy.blocked.map((c) => (
              <button
                key={c.id}
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    await api("companies/" + c.id + "/block/", {
                      enabled: false,
                    });
                    await load();
                    await refresh();
                  })
                }
              >
                {t("Entsperren", "Unblock")} · {c.name}
              </button>
            ))}
            <details>
              <summary>{t("Letzte Aktivitäten", "Recent activity")}</summary>
              {privacy.activity.map((a, i) => (
                <p key={i}>
                  {new Date(a.created).toLocaleString(en ? "en-GB" : "de-DE")} ·{" "}
                  {a.action}
                </p>
              ))}
            </details>
            {!sandbox && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const password = new FormData(e.currentTarget).get(
                    "password",
                  );
                  run(async () => {
                    await api("privacy/", { action: "signout", password });
                    location.reload();
                  });
                }}
              >
                <label>
                  {t("Aktuelles Passwort", "Current password")}
                  <input
                    name="password"
                    autoComplete="current-password"
                    type="password"
                    required
                  />
                </label>
                <button disabled={busy}>
                  {t("Überall abmelden", "Sign out everywhere")}
                </button>
              </form>
            )}
          </>
        )}
      </details>
      {!candidate && !sandbox && (
        <details className="hub">
          <summary>{t("Teamzugang", "Team access")}</summary>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const token = new FormData(e.currentTarget).get("token");
              run(async () => {
                await api("team/", { action: "join", token });
                location.reload();
              });
            }}
          >
            <label>
              {t(
                "Einladungscode für deine bestätigte E-Mail",
                "Invitation code for your verified email",
              )}
              <input name="token" required maxLength={100} />
            </label>
            <button disabled={busy}>{t("Team beitreten", "Join team")}</button>
          </form>
          {companies
            .filter((c) => c.owner && c.approved)
            .map((c) => (
              <Members key={c.id} company={c} t={t} run={run} busy={busy} />
            ))}
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </>
  );
}

function Members({
  company,
  t,
  run,
  busy,
}: {
  company: Company;
  t: (de: string, en: string) => string;
  run: (fn: () => Promise<void>) => void;
  busy: boolean;
}) {
  const [team, set] = useState<Team>();
  const change = (data?: object) =>
    run(async () =>
      set(
        await api<Team>(
          data ? "team/" : "team/?company=" + company.id,
          data && { company: company.id, ...data },
        ),
      ),
    );
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) change();
        else set(undefined);
      }}
    >
      <summary>{company.name}</summary>
      {team && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              change({
                action: "invite",
                email: new FormData(e.currentTarget).get("email"),
                offices: new FormData(e.currentTarget).get("scope")==="limited" ? new FormData(e.currentTarget).getAll("offices") : null,
              });
            }}
          >
            <label>
              {t("E-Mail des Teammitglieds", "Recruiter email")}
              <input type="email" name="email" required />
            </label>
            <label>{t("Berechtigung","Access")}<select name="scope" defaultValue="full"><option value="full">{t("Alle Standorte","All offices")}</option><option value="limited">{t("Nur gewählte Standorte","Selected offices only")}</option></select></label>
            <label>{t("Standorte (Mehrfachauswahl)","Offices (multiple selection)")}<select multiple name="offices">{company.locations?.map(c=><option key={c}>{c}</option>)}</select></label>
            <button disabled={busy}>
              {t("Einladung erstellen", "Create invitation")}
            </button>
          </form>
          {team.token && (
            <p>
              {t(
                "Code vertraulich übermitteln · 24 Stunden gültig",
                "Share privately · valid for 24 hours",
              )}{" "}
              <code>{team.token}</code>
            </p>
          )}
          {team.pending.map((p) => (
            <button
              disabled={busy}
              key={p.id}
              onClick={() => change({ action: "cancel", id: p.id })}
            >
              {t("Einladung zurückziehen", "Cancel invitation")} #{p.id} ·{" "}
              {new Date(p.created).toLocaleString(t("de-DE", "en-GB"))}
            </button>
          ))}
          {team.members.map(m=><section key={m.id} className="stack">
            <strong>{m.user__email}</strong>
            <form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);change({action:"scope",id:m.id,offices:f.get("scope")==="limited"?f.getAll("offices"):null})}}>
              <label>{t("Berechtigung","Access")}<select name="scope" defaultValue={m.offices===null?"full":"limited"}><option value="full">{t("Alle Standorte","All offices")}</option><option value="limited">{t("Nur gewählte Standorte","Selected offices only")}</option></select></label>
              <label>{t("Standorte","Offices")}<select name="offices" multiple defaultValue={m.offices||[]}>{company.locations?.map(c=><option key={c}>{c}</option>)}</select></label>
              <button disabled={busy}>{t("Berechtigung speichern","Save access")}</button>
            </form>
            <button disabled={busy} onClick={()=>window.confirm(t("Zugang entziehen?","Revoke access?"))&&change({action:"remove",id:m.id})}>{t("Entfernen","Remove")}</button>
          </section>)}
        </>
      )}
    </details>
  );
}


type Ticket = { id: number; subject: string; body: string; response: string; resolved: boolean; created: string };
function Support({ en }: { en: boolean }) {
  const t = (de: string, eng: string) => en ? eng : de;
  const [rows, set] = useState<Ticket[]>([]), [busy, wait] = useState(false), [error, fail] = useState(false);
  async function load(form?: HTMLFormElement) {
    wait(true); fail(false);
    try {
      if (form) {
        const d = new FormData(form);
        await api("support/", {subject: d.get("subject"), body: d.get("body")});
        form.reset();
      }
      set(await api<Ticket[]>("support/"));
    } catch { fail(true); } finally { wait(false); }
  }
  return <details className="hub" onToggle={e => { if (e.currentTarget.open) void load(); }}>
    <summary>{t("Hilfe und Support", "Help and support")}</summary>
    <form onSubmit={e => { e.preventDefault(); void load(e.currentTarget); }}>
      <label>{t("Betreff", "Subject")}<input name="subject" required maxLength={120}/></label>
      <label>{t("Anliegen", "Issue")}<textarea name="body" required maxLength={4000}/></label>
      <button disabled={busy}>{t("Supportanfrage senden", "Send support request")}</button>
    </form>
    <button disabled={busy} onClick={() => void load()}>{t("Aktualisieren", "Refresh")}</button>
    {error && <p role="alert">{t("Support nicht verfügbar", "Support unavailable")}</p>}
    {rows.map(row => <section key={row.id} className="card">
      <small>#{row.id} · {row.resolved ? t("Erledigt", "Resolved") : t("Offen", "Open")}</small>
      <h3>{row.subject}</h3><p>{row.body}</p>
      {row.response && <><b>{t("Antwort vom Support", "Support response")}</b><p>{row.response}</p></>}
    </section>)}
  </details>;
}
