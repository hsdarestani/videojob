"use client";
import { useEffect, useState } from "react";
import { Check, Copy, Sparkles } from "lucide-react";
import { api, Company, Job, Profile } from "./api";

type Options = {
  enabled: boolean;
  premium_variants_left?: number | null;
  providers: string[];
  purposes: string[];
  policy: string;
  applications_per_day: number;
  max_applications: number;
};
type Attempt = {
  id: string;
  purpose: string;
  created: string;
  vendor: string;
  model: string;
  state: string;
  input_tokens: number;
  output_tokens: number;
};
type Draft = {
  flag?: boolean;
  id: string;
  text?: string;
  fields?: { field: string; quote: string; start: number }[];
  reasons?: string[];
};
type Props = {
  onStoryboard?: (text: string) => void;
  onVacancy?: (company: number, text: string) => void;
  onApplication?: (job: number, text: string) => void;
  en: boolean;
  me: Profile;
  jobs: Job[];
  companies: Company[];
};

export function Assistant(props: Props) {
  return <Editor key={props.me.email + props.me.role} {...props} />;
}

function Editor({ en, me, jobs, companies, onStoryboard, onVacancy, onApplication }: Props) {
  const t = (de: string, english: string) => (en ? english : de);
  const employer = me.role === "employer";
  const labels: Record<string, string> = {
    fraud: t("Betrugshinweise in Stellenanzeigen", "Vacancy fraud indicators"),
    moderation: t("Stellenanzeige prüfen", "Review vacancy safety"),
    career: t("Berufsberatung", "Career advice"),
    alternatives: t("Neue Berufswege", "Alternative careers"),
    interview: t("Vorstellungsgespräch üben", "Interview coaching"),
    cv: t("Lebenslauf entwerfen", "Draft a CV"),
    parse: t("Angaben aus Lebenslauf erkennen", "Extract CV details"),
    variant: t("Lebenslauf anpassen", "Adapt CV to a role"),
    application: t("Bewerbungsnachricht", "Application note"),
    fit: t("Abgleich mit der Stelle", "Job fit"),
    vacancy: t("Stellenbeschreibung", "Job description"),
    storyboard: t("Szenenplanung für ein Video", "Video storyboard"),
  };
  const names: Record<string, string> = {
    skills: t("Kenntnisse", "Skills"),
    languages: t("Sprachen", "Languages"),
    education: t("Bildung", "Education"),
    training: t("Ausbildung", "Training"),
    current: t("Aktuelle Tätigkeit", "Current role"),
  };
  const [config, configure] = useState<Options>();
  const [purpose, choose] = useState(employer ? "vacancy" : "career");
  const [excerpt, edit] = useState("");
  const [job, target] = useState("");
  const [company, organization] = useState("");
  const [consent, agree] = useState(false);
  const [draft, setDraft] = useState<Draft>();
  const [original, init] = useState("");
  const [text, revise] = useState("");
  const [approved, confirm] = useState(false);
  const [saved, markSaved] = useState(false);
  const [busy, wait] = useState(false);
  const [notice, tell] = useState("");
  const [history, showHistory] = useState<Attempt[]>();
  const staff = ["fraud", "moderation"].includes(purpose);
  const vacancy = jobs.find((j) => j.id === Number(job));
  const requiresJob =
    staff || ["fit", "variant", "application"].includes(purpose);
  useEffect(() => {
    let live = true;
    api<Options>("ai/options/")
      .then((value) => {
        if (live) {
          configure(value);
          if (
            employer &&
            !companies.some((c) => c.approved) &&
            value.purposes?.includes("moderation")
          )
            choose("moderation");
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const hasCompany = companies.some((c) => c.approved);
  if (
    !config?.enabled ||
    (employer && !hasCompany && !config.purposes.includes("moderation"))
  )
    return null;

  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    tell("");
    try {
      await fn();
    } catch (error) {
      tell(
        error instanceof Error && error.message === "redact"
          ? t(
              "Entferne Kontaktdaten und Links.",
              "Remove contact details and links.",
            )
          : t(
              "Nicht verfügbar. Prüfe dein Limit und die Eingaben.",
              "Unavailable. Check your limit and input.",
            ),
      );
    } finally {
      wait(false);
    }
  }
  function review(discard: boolean) {
    if (!draft) return;
    run(async () => {
      await api("ai/" + draft.id + "/review/", {
        decision: discard
          ? "discarded"
          : text === original
            ? "approved"
            : "edited",
      });
      if (discard) clear();
      else confirm(true);
    });
  }
  function clear() {
    setDraft(undefined);
    markSaved(false);
    edit("");
    init("");
    revise("");
    confirm(false);
    agree(false);
    tell("");
  }

  return (
    <details className="hub">
      <summary>
        <Sparkles size={16} /> {t("KI-Schreibwerkstatt", "AI writing studio")}
      </summary>
      <div className="stack" aria-busy={busy}>
        {!draft ? (
          <>
            <p>
              {t(
                "Nutze nur anonymisierte Auszüge ohne Namen, Kontaktdaten oder vertrauliche Angaben. Prüfe jede Antwort. Nichts wird automatisch veröffentlicht oder verschickt.",
                "Use anonymized excerpts only. Remove names, contact details and confidential information. Check every answer. Nothing is published or sent to employers automatically.",
              )}
            </p>
            <label>
              {t("Ziel", "Task")}
              <select
                disabled={busy}
                value={purpose}
                onChange={(e) => {
                  choose(e.target.value);
                  agree(false);
                  tell("");
                }}
              >
                {Object.keys(labels)
                  .filter(
                    (key) =>
                      config.purposes.includes(key) &&
                      (!employer ||
                        hasCompany ||
                        ["fraud", "moderation"].includes(key)),
                  )
                  .map((key) => (
                    <option key={key} value={key}>
                      {labels[key]}
                    </option>
                  ))}
              </select>
            </label>
            {purpose === "variant" && config.premium_variants_left != null && (
              <p>{t("Premium-Varianten heute verfügbar", "Premium variants available today")} · {config.premium_variants_left}</p>
            )}
            {purpose === "application" && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const applications_per_day = Number(
                    new FormData(e.currentTarget).get("daily"),
                  );
                  run(async () => {
                    configure(
                      await api<Options>(
                        "ai/options/",
                        { applications_per_day },
                        "PATCH",
                      ),
                    );
                    agree(false);
                    tell(t("Limit gespeichert", "Limit saved"));
                  });
                }}
              >
                <label>
                  {t(
                    "Nachrichtenentwürfe pro Tag (UTC)",
                    "Note drafts per day (UTC)",
                  )}
                  <input
                    name="daily"
                    type="number"
                    min={0}
                    required
                    max={config.max_applications}
                    defaultValue={config.applications_per_day}
                  />
                </label>
                <button disabled={busy}>
                  {t("Limit speichern", "Save limit")}
                </button>
              </form>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!consent) return;
                run(async () => {
                  agree(false);
                  const result = await api<Draft>("ai/draft/", {
                    purpose,
                    excerpt: staff ? "" : excerpt,
                    consent,
                    policy: config.policy,
                    locale: en ? "en" : "de",
                    ...(requiresJob ? { job: Number(job) } : {}),
                    ...(employer && !staff ? { company: Number(company) } : {}),
                  });
                  const value =
                    result.text ||
                    (staff ? result.reasons?.join("\n") : "") ||
                    result.fields
                      ?.map((f) => names[f.field] + " · " + f.quote)
                      .join("\n") ||
                    "";
                  if (purpose === "variant" && config.premium_variants_left != null)
                    configure({...config, premium_variants_left: Math.max(0, config.premium_variants_left - 1)});
                  setDraft(result);
                  init(value);
                  revise(value);
                });
              }}
            >
              {requiresJob && (
                <label>
                  {t("Stelle im Feed", "Job from your feed")}
                  <select
                    required
                    disabled={busy}
                    value={job}
                    onChange={(e) => {
                      target(e.target.value);
                      agree(false);
                    }}
                  >
                    <option value="">
                      {t("Stelle auswählen", "Choose a job")}
                    </option>
                    {jobs.map((j) => (
                      <option key={j.id} value={j.id}>
                        {j.title} · {j.organization.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {employer && !staff && (
                <label>
                  {t("Unternehmen", "Company")}
                  <select
                    required
                    disabled={busy}
                    value={company}
                    onChange={(e) => {
                      organization(e.target.value);
                      agree(false);
                    }}
                  >
                    <option value="">
                      {t("Auswählen", "Choose a company")}
                    </option>
                    {companies
                      .filter((c) => c.approved)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              {staff ? (
                <>
                  <p>
                    {t(
                      "Nur zur menschlichen Prüfung. Es erfolgt keine automatische Sperrung. Prüfe den Auszug auf vertrauliche Angaben.",
                      "For human review. No automatic enforcement. Check the excerpt for confidential information.",
                    )}
                  </p>
                  <blockquote>{vacancy?.description.slice(0, 2500)}</blockquote>
                </>
              ) : (
                <label>
                  {t("Anonymisierte Notizen", "Anonymized notes")}
                  <textarea
                    required
                    disabled={busy}
                    maxLength={2500}
                    rows={6}
                    value={excerpt}
                    onChange={(e) => {
                      edit(e.target.value);
                      agree(false);
                    }}
                  />
                </label>
              )}
              <label>
                <input
                  required
                  disabled={busy}
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => agree(e.target.checked)}
                />
                {staff
                  ? t(
                      "Ich erlaube die einmalige Verarbeitung der ersten 2500 Zeichen der aktuellen Stellenbeschreibung",
                      "I authorize one-time processing of the first 2500 characters of the current job description",
                    )
                  : t(
                      "Ich erlaube die einmalige Verarbeitung meiner Notizen",
                      "I agree to one-time processing of these notes",
                    )}
                {requiresJob &&
                  t(
                    " sowie von Stellentitel, Branche und Arbeitsmodell",
                    " plus job title, industry and employment type",
                  )}
                {t(" durch ", " by ")}
                {config.providers.join(
                  t(" oder ersatzweise ", " or, on outage, "),
                )}
                .
              </label>
              <button
                className="primary"
                disabled={
                  busy ||
                  !consent ||
                  (staff ? !vacancy : !excerpt.trim()) ||
                  (purpose === "variant" && config.premium_variants_left === 0) ||
                  (purpose === "application" && !config.applications_per_day)
                }
              >
                {busy
                  ? t("Wird bearbeitet …", "Working…")
                  : t("Entwurf erstellen", "Create draft")}{" "}
                <Sparkles />
              </button>
            </form>
          </>
        ) : (
          <>
            <h3>
              {labels[purpose]} {approved && <Check />}
            </h3>
            {staff ? (
              <p>
                {draft.flag
                  ? t("Prüfhinweis", "Potential concern")
                  : t("Kein Hinweis erkannt", "No concern detected")}
              </p>
            ) : (
              draft.reasons?.map((reason, i) => <p key={i}>{reason}</p>)
            )}
            {draft.fields?.map((f, i) => (
              <p key={i}>
                {t("Quelle ab Zeichen ", "Source from character ")}
                {f.start + 1} · {f.quote}
              </p>
            ))}
            <label>
              {approved
                ? t("Geprüfte Fassung", "Reviewed version")
                : t("Prüfen und bearbeiten", "Check and edit")}
              <textarea
                rows={9}
                readOnly={approved || busy}
                value={text}
                maxLength={purpose === "application" ? 1500 : 5000}
                onChange={(e) => revise(e.target.value)}
              />
            </label>
            {approved ? (
              <>
                <p>
                  {t(
                    "Kopiere den geprüften Text. Es wird nichts automatisch übernommen.",
                    "Copy the reviewed text. Nothing is imported automatically.",
                  )}
                </p>
                {purpose === "vacancy" && onVacancy && <button disabled={busy} onClick={()=>onVacancy(Number(company),text)}>{t("In neues Stellenformular übernehmen","Transfer to new vacancy form")}</button>}
                {purpose === "application" && onApplication && <button disabled={busy} onClick={()=>onApplication(Number(job),text)}>{t("Bewerbungsformular öffnen","Open application form")}</button>}
                {purpose === "storyboard" && onStoryboard && (
                  <button
                    onClick={() => {
                      onStoryboard(text);
                      tell(
                        t(
                          "Im Videostudio verfügbar",
                          "Available in video studio",
                        ),
                      );
                    }}
                  >
                    {t("An Videostudio übergeben", "Send to video studio")}
                  </button>
                )}
                {["cv", "variant", "parse"].includes(purpose) && !saved && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const title = String(
                        new FormData(e.currentTarget).get("title") || "",
                      ).trim();
                      run(async () => {
                        await api("cvs/", {
                          action: "create",
                          title,
                          body: text,
                        });
                        markSaved(true);
                        tell(
                          t(
                            "Als private Version gespeichert. Öffne dein Profil erneut, um sie freizugeben.",
                            "Saved privately. Reopen your profile to approve this version.",
                          ),
                        );
                      });
                    }}
                  >
                    <label>
                      {t(
                        "Name der neuen Lebenslaufversion",
                        "Name for this CV version",
                      )}
                      <input
                        name="title"
                        required
                        maxLength={80}
                        disabled={busy}
                      />
                    </label>
                    <button disabled={busy}>
                      {t(
                        "Als privaten Entwurf speichern",
                        "Save a private CV draft",
                      )}
                    </button>
                  </form>
                )}
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await navigator.clipboard.writeText(text);
                      tell(t("Kopiert", "Copied"));
                    })
                  }
                >
                  {t("Kopieren", "Copy")} <Copy />
                </button>
                <button disabled={busy} onClick={clear}>
                  {t("Editor leeren", "Clear editor")}
                </button>
              </>
            ) : (
              <>
                <button
                  className="primary"
                  disabled={busy || !text.trim()}
                  onClick={() => review(false)}
                >
                  {t("Als geprüft markieren", "Mark reviewed")} <Check />
                </button>
                <button disabled={busy} onClick={() => review(true)}>
                  {t("Verwerfen", "Discard")}
                </button>
              </>
            )}
          </>
        )}
        <details
          onToggle={(e) => {
            if (e.currentTarget.open)
              run(async () =>
                showHistory(
                  (await api<{ attempts: Attempt[] }>("ai/usage/")).attempts,
                ),
              );
            else showHistory(undefined);
          }}
        >
          <summary>
            {t("Meine letzten KI-Anfragen", "My recent AI requests")}
          </summary>
          {history?.length === 0 && (
            <p>{t("Noch keine Anfragen", "No requests yet")}</p>
          )}
          {history?.map((item) => (
            <p key={item.id}>
              {new Date(item.created).toLocaleString(en ? "en-GB" : "de-DE")} ·{" "}
              {labels[item.purpose] || item.purpose} · {item.vendor} /{" "}
              {item.model} · {item.state} ·{" "}
              {(item.input_tokens || 0) + (item.output_tokens || 0)} Tokens
            </p>
          ))}
        </details>
        <p role="status">{notice}</p>
      </div>
    </details>
  );
}
