import { useEffect, useState } from "react";
import { api, Application } from "./api";

type Props = { en: boolean; run: (fn: () => Promise<void>) => void };
type Reminder = {
  push?: {enabled:boolean; invalid:boolean; receipts:number};
  enabled: boolean;
  due: { id: number; starts: string; application__job__title: string }[];
};
type Result = {
  status: string;
  external: boolean;
  feedback: boolean;
  agreement?: {
    created: string;
    reference: string;
    terms: string;
    digest: string;
    delivered: string;
    acknowledged: string;
    consented: string;
    envelope: string;
    signed: string;
    signing_url?: string;
  };
};

export function Reminders({ en, run }: Props) {
  const [state, set] = useState<Reminder>();
  const t = (de: string, eng: string) => (en ? eng : de);
  useEffect(() => {
    let active = true;
    const reload = () =>
      api<Reminder>("hiring/reminders/")
        .then((r) => {
          if (active) set(r);
        })
        .catch(() => {
          if (active) set(undefined);
        });
    reload();
    const timer = setInterval(reload, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  if (!state) return null;
  return (
    <aside>
      <label>
        <input
          type="checkbox"
          checked={state.enabled}
          onChange={() =>
            run(async () =>
              set(
                await api<Reminder>(
                  "hiring/reminders/",
                  { enabled: !state.enabled },
                  "PATCH",
                ),
              ),
            )
          }
        />
        {t(
          "Erinnerungen hier anzeigen · nächste 24 Stunden",
          "Show interview reminders here · next 24 hours",
        )}
      </label>
      {state.push && <fieldset>
        <legend>{t("Push Simulation · kein Versand", "Push simulation · no external delivery")}</legend>
        <label><input type="checkbox" checked={state.push.enabled}
          onChange={() => run(async () => {
            await api("hiring/destination/", {action:state.push?.enabled?"disable":"enable"});
            set(await api<Reminder>("hiring/reminders/"));
          })}/>{t("Testgerät verbinden", "Connect test device")}</label>
        {state.push.enabled && <button type="button" onClick={()=>run(async()=>{
          await api("hiring/destination/", {action:"invalidate"});
          set(await api<Reminder>("hiring/reminders/"));
        })}>{t("Gerät widerrufen","Revoke device")}</button>}
        <p role="status">{state.push.invalid ? t("Gerät ungültig","Invalid device") :
          t("Simulierte Erinnerungen: ", "Simulated reminders: ") + state.push.receipts}</p>
      </fieldset>}
      {state.due.map((m) => (
        <p key={m.id}>
          {m.application__job__title} ·{" "}
          {new Date(m.starts).toLocaleString(en ? "en-GB" : "de-DE")}
        </p>
      ))}
    </aside>
  );
}

export function Hiring({
  en,
  run,
  a,
  employer,
  reload,
}: { a: Application; employer: boolean; reload: () => Promise<void> } & Props) {
  const [state, set] = useState<Result>(),
    [sent, done] = useState(false);
  const [terms, editTerms] = useState("");
  const [templates, setTemplates] = useState<{id:number;title:string;body:string}[]>();
  const [templateTitle, nameTemplate] = useState("");
  const t = (de: string, eng: string) => (en ? eng : de);
  const base = "hiring/" + a.id + "/",
    doc = state?.agreement;
  const prompts: Record<string,string>={
    draft:t("Entwurf zur Prüfung speichern? Er wird noch nicht zugestellt.","Save a draft for review? It will stay private until delivery."),
    deliver:t("Diese Version jetzt zustellen? Die andere Person kann den Vertrag dann herunterladen.","Deliver this version now? The applicant will be able to download it."),
    void:t("Diese Vertragsversion zurückziehen? Sie kann danach nicht mehr unterzeichnet werden.","Withdraw this agreement version? It will no longer be available for signing."),
    acknowledge:t("Nur den Empfang bestätigen? Dabei wird der Vertrag nicht unterschrieben.","Confirm receipt only? This does not sign the agreement."),
    authorize:t("Die externe Unterzeichnung dieser Vertragsversion erlauben?","Allow external signing of this agreement version?"),
    link:t("Den Signaturvorgang mit dieser Version verknüpfen?","Link the signing request to this version?")
  };
  function submit(action?: string, data: object = {}) {
    if (
      action &&
      !window.confirm(
        prompts[action]+"\n"+a.job+" · "+a.company,
      )
    )
      return;
    run(async () => {
      const result = await api<Result>(
        base,
        action
          ? {
              action,
              consent: true,
              reference: doc?.reference,
              digest: doc?.digest,
              ...data,
            }
          : undefined,
      );
      set(result);
      if (action) await reload();
    });
  }
  function templateChange(method = "GET", id?: number) {
    run(async () => {
      const path = base + "templates/" + (id ? `?id=${id}` : "");
      const payload = method === "POST" ? {title: templateTitle.trim(), body: terms.trim()} : undefined;
      const result = await api<{templates: {id:number;title:string;body:string}[]}>(path, payload, method);
      setTemplates(result.templates);
      if (method === "POST") nameTemplate("");
    });
  }
  return (
    <details
      className="hub"
      onToggle={(e) => {
        if (e.currentTarget.open) submit();
        else set(undefined);
      }}
    >
      <summary>{t("Vertrag und Einstellung", "Agreement and hiring")}</summary>
      <button onClick={() => submit()}>
        {t("Stand aktualisieren", "Refresh status")}
      </button>
      {state &&
        !doc &&
        employer &&
        ["offer", "negotiation"].includes(state.status) && (
          <>
          <details onToggle={(event) => {if (event.currentTarget.open) templateChange();}}>
            <summary>{t("Vertragsvorlagen", "Contract templates")}</summary>
            {templates?.map((row) => <div key={row.id} className="row">
              <button onClick={() => editTerms(row.body)}>{row.title}</button>
              <button onClick={() => {
                if (window.confirm(t("Diese Vorlage löschen?", "Delete this template?"))) templateChange("DELETE", row.id);
              }}>{t("Löschen", "Delete")}</button>
            </div>)}
            <label>{t("Vorlagenname", "Template name")}
              <input value={templateTitle} maxLength={100} onChange={(event) => nameTemplate(event.target.value)} />
            </label>
            <button disabled={!templateTitle.trim() || !terms.trim()} onClick={() => templateChange("POST")}>
              {t("Vertragstext als Vorlage speichern", "Save terms as a template")}
            </button>
          </details>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit("draft", {
                terms: new FormData(e.currentTarget).get("terms"),
              });
            }}
          >
            <label>
              {t("Vertragstext", "Terms")}
              <textarea name="terms" value={terms} onChange={(event) => editTerms(event.target.value)}
                maxLength={16000} required rows={7} />
            </label>
            <small>
              {t("Platzhalter", "Placeholders")} ·{" "}
              {"{company} {position} {city}"}
            </small>
            <button>
              {t("Entwurf speichern und prüfen", "Save and preview draft")}
            </button>
          </form>
          </>
        )}
      {state && !doc && !employer && state.status !== "hired" && (
        <p>
          {t("Noch kein Vertrag zugestellt.", "No agreement delivered yet.")}
        </p>
      )}
      {doc && (
        <>
          <article className="agreementPreview">
            <h3>{a.job}</h3>
            <span>{a.company} · {new Date(doc.created).toLocaleString(en?"en-GB":"de-DE",{dateStyle:"medium",timeStyle:"short"})}</span>
            <div className="agreementTerms">{doc.terms}</div>
          </article>
          <a href={"/api/" + base + "agreements/" + doc.reference + ".pdf"}>
            {t("Vertragskopie herunterladen", "Download agreement copy")} · PDF
          </a>
          <details>
          <summary>{t("Versionsnachweis","Version evidence")}</summary>
          <p>SHA-256 · {doc.digest}</p>
          <a href={"/api/"+base+"copy/"}>{t("Vertragstext und Nachweis herunterladen","Download terms and evidence")} · JSON</a></details>
          <p>
            {doc.signed
              ? t("Unterzeichnet", "Signed")
              : doc.envelope
                ? t("Unterschrift ausstehend", "Awaiting signature")
                : doc.consented
                  ? t("Signaturfreigabe erteilt", "Signing authorized")
                  : doc.acknowledged
                    ? t("Empfang bestätigt", "Receipt acknowledged")
                    : doc.delivered
                      ? t("Zugestellt", "Delivered")
                      : t("Entwurf", "Draft")}
          </p>
          {!employer && doc.signing_url && <a className="primary" href={doc.signing_url} target="_blank" rel="noopener noreferrer">
            {t("Zum Signaturdienst", "Open signing service")}
          </a>}
          {!doc.signed && state.status !== "hired" && (
            <>
              {employer && !doc.delivered && (
                <button onClick={() => submit("deliver")}>
                  {t("Vertrag zustellen", "Deliver agreement")}
                </button>
              )}
              {employer && !doc.envelope && (
                <button onClick={() => submit("void")}>
                  {t("Version zurückziehen", "Void version")}
                </button>
              )}
              {!employer && !doc.acknowledged && (
                <button onClick={() => submit("acknowledge")}>
                  {t(
                    "Nur Empfang bestätigen · keine Unterschrift",
                    "Acknowledge receipt only · no signature",
                  )}
                </button>
              )}
              {!employer &&
                state.external &&
                doc.acknowledged &&
                !doc.consented && (
                  <button onClick={() => submit("authorize")}>
                    {t(
                      "Externe Signatur erlauben",
                      "Authorize external signature",
                    )}
                  </button>
                )}
              {employer && state.external && doc.consented && !doc.envelope && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    submit("link", {
                      envelope: form.get("envelope"),
                      signing_url: form.get("signing_url"),
                    });
                  }}
                >
                  <label>
                    {t(
                      "Vorgangsnummer des Signaturdienstes",
                      "Signature provider envelope ID",
                    )}
                    <input name="envelope" required maxLength={128} />
                  </label>
                  <label>
                    {t("Persönlicher Signaturlink (optional)", "Personal signing link (optional)")}
                    <input type="url" name="signing_url" maxLength={800} />
                  </label>
                  <button>{t("Verknüpfen", "Link envelope")}</button>
                </form>
              )}
            </>
          )}
        </>
      )}
      {!employer &&
        state?.status === "hired" &&
        (sent || state.feedback ? (
          <p>{t("Rückmeldung erhalten", "Feedback received")}</p>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const data = Object.fromEntries(new FormData(e.currentTarget));
              run(async () => {
                await api(base + "feedback/", { ...data, consent: true });
                done(true);
              });
            }}
          >
            <label>
              {t("Bewertung (1–5)", "Rating (1–5)")}
              <input required type="number" min={1} max={5} name="score" />
            </label>
            <label>
              {t("Rückmeldung", "Feedback")}
              <textarea name="comment" maxLength={1000} />
            </label>
            <label>
              {t("Neue Verfügbarkeit", "New availability")}
              <select name="availability" required defaultValue="">
                <option disabled value="">
                  —
                </option>
                <option value="active">{t("Aktiv", "Active")}</option>
                <option value="open">{t("Offen", "Open")}</option>
                <option value="unavailable">
                  {t("Nicht verfügbar", "Unavailable")}
                </option>
              </select>
            </label>
            <button>
              {t(
                "Feedback senden und Profil aktualisieren",
                "Send feedback and update profile",
              )}
            </button>
          </form>
        ))}
    </details>
  );
}
