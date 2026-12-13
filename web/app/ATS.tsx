import { ReviewTools } from "./ReviewTools";
import { useEffect, useState } from "react";
import { api, Application, Job } from "./api";

type Revision = { id: number; mine: boolean; created: string; text: string };
type History = { revisions: Revision[]; more: boolean };
type Template = { id: number; title: string; text: string };
type Cost = {
  owner: boolean;
  version: number;
  amount: string | null;
  currency: string;
  applications: number;
  average: string | null;
};

function Review({ en, path }: { en: boolean; path: string }) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [history, set] = useState<History>();
  const [text, edit] = useState("");
  const [status, report] = useState("");
  useEffect(() => {
    let active = true;
    api<History>(path)
      .then((data) => {
        if (!active) return;
        set(data);
        edit(data.revisions[0]?.text || "");
      })
      .catch(() => active && report("error"));
    return () => {
      active = false;
    };
  }, [path]);
  const rows = history?.revisions || [];
  async function update(action: "save" | "older" | "refresh") {
    report("busy");
    try {
      if (action === "older") {
        const query =
          path + (path.includes("?") ? "&" : "?") + "before=" + rows.at(-1)!.id;
        const data = await api<History>(query);
        set({ ...data, revisions: [...rows, ...data.revisions] });
      } else {
        const body =
          action === "save" ? { text, version: rows[0]?.id || 0 } : undefined;
        const data = await api<History>(path, body);
        set(data);
        edit(data.revisions[0]?.text || "");
      }
      report(action === "save" ? "saved" : "");
    } catch {
      set(undefined);
      report("error");
    }
  }
  return (
    <>
      {status === "error" && (
        <p role="alert">
          {t(
            "Zugriff oder Version geändert. Entwurf vor dem Neuladen kopieren.",
            "Check access or version. Copy your draft before reloading.",
          )}
          <button onClick={() => update("refresh")}>
            {t("Neu laden", "Reload")}
          </button>
        </p>
      )}
      <label>
        {t("Gemeinsame Einschätzung · nur intern", "Shared review · team only")}
        <textarea
          maxLength={2000}
          value={text}
          disabled={!history || status === "busy"}
          onChange={(e) => {
            edit(e.target.value);
            if (history) report("");
          }}
        />
      </label>
      <button
        disabled={
          !history ||
          !text.trim() ||
          text.trim() === rows[0]?.text ||
          status === "busy"
        }
        onClick={() => update("save")}
      >
        {t("Version speichern", "Save revision")}
      </button>
      {status === "saved" && <p role="status">{t("Gespeichert", "Saved")}</p>}
      {rows.length > 0 && (
        <details>
          <summary>{t("Versionsverlauf", "Revision history")}</summary>
          {rows.map((row) => (
            <article key={row.id}>
              <small>
                {row.mine ? t("Ich", "Me") : "Team"} ·{" "}
                {new Date(row.created).toLocaleString(en ? "en-GB" : "de-DE")}
              </small>
              <p>{row.text}</p>
            </article>
          ))}
          {history?.more && (
            <button
              disabled={status === "busy"}
              onClick={() => update("older")}
            >
              {t("Ältere Versionen", "Older revisions")}
            </button>
          )}
        </details>
      )}
    </>
  );
}

function Templates({
  en,
  application,
}: {
  en: boolean;
  application: Application;
}) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const path = "companies/" + application.company_id + "/templates/";
  const [rows, set] = useState<Template[]>([]);
  const [selected, select] = useState<number>();
  const [title, name] = useState("");
  const [text, edit] = useState("");
  const [status, report] = useState("");
  useEffect(() => {
    let active = true;
    api<Template[]>(path)
      .then((data) => active && set(data))
      .catch(() => active && report("error"));
    return () => {
      active = false;
    };
  }, [path]);
  async function useText(save: boolean) {
    report("busy");
    try {
      if (save) {
        const item = await api<Template>(path, { title, text });
        set([...rows, item]);
        name("");
        select(undefined);
      } else {
        await api("applications/" + application.id + "/messages/", {
          kind: "chat",
          template_id: selected,
          text,
        });
        edit("");
        select(undefined);
      }
      report(save ? "saved" : "sent");
    } catch {
      report("error");
    }
  }
  return (
    <details>
      <summary>
        {t("Nachrichtenvorlagen", "Message templates")} · {application.company}
      </summary>
      <fieldset disabled={status === "busy"}>
        <label>
          {t("Vorlage auswählen", "Choose a template")}
          <select
            value={selected ?? ""}
            onChange={(e) => {
              select(Number(e.target.value));
              edit(
                rows.find((row) => row.id === Number(e.target.value))?.text ||
                  "",
              );
              report("");
            }}
          >
            <option value="" disabled>
              —
            </option>
            {rows.map((row) => (
              <option key={row.id} value={row.id}>
                {row.title}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t("Nachricht an Bewerber", "Message to applicant")}
          <textarea
            maxLength={2000}
            value={text}
            onChange={(e) => {
              edit(e.target.value);
              report("");
            }}
          />
        </label>
        <button disabled={!text.trim()} onClick={() => useText(false)}>
          {t("Im Chat senden", "Send in chat")}
        </button>
        <label>
          {t("Name der neuen Teamvorlage", "New team template name")}
          <input
            value={title}
            maxLength={100}
            onChange={(e) => name(e.target.value)}
          />
        </label>
        <button
          disabled={!title.trim() || !text.trim()}
          onClick={() => useText(true)}
        >
          {t("Als Teamvorlage speichern", "Save as team template")}
        </button>
      </fieldset>
      <p role="status">
        {status === "saved"
          ? t("Gespeichert", "Saved")
          : status === "sent"
            ? t("Gesendet", "Sent")
            : status === "error"
              ? t("Zugriff prüfen", "Check access")
              : ""}
      </p>
    </details>
  );
}

export function ATS({
  application,
  en,
}: {
  application: Application;
  en: boolean;
}) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [open, expand] = useState(false);
  const [target, choose] = useState("");
  const id = application.documents.includes(target) ? target : "";
  const path =
    "applications/" +
    application.id +
    "/collaboration/" +
    (id ? "?document=" + id : "");
  return (
    <details className="talent" onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>
        {t("Teamarbeit und Vorlagen", "Team review and templates")}
      </summary>
      {open && (
        <>
          <label>
            {t("Bezug", "Review target")}
            <select value={id} onChange={(e) => choose(e.target.value)}>
              <option value="">{t("Bewerbung", "Application")}</option>
              {application.documents.map((doc, i) => (
                <option key={doc} value={doc}>
                  PDF {i + 1}
                </option>
              ))}
            </select>
          </label>
          {id && (
            <a href={"/api/assets/" + id + "/document.pdf"}>
              {t("Dokument öffnen", "Open document")}
            </a>
          )}
          <ReviewTools
            key={application.status}
            en={en}
            application={application}
          />
          <Review key={path} path={path} en={en} />
          <Templates en={en} application={application} />
        </>
      )}
    </details>
  );
}

export function Spend({ job, en }: { job: Job; en: boolean }) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [open, expand] = useState(false);
  const [data, set] = useState<Cost>();
  const [status, report] = useState("");
  const path = "jobs/" + job.id + "/costs/";
  useEffect(() => {
    if (!open) return;
    let active = true;
    set(undefined);
    report("");
    api<Cost>(path)
      .then((row) => active && set(row))
      .catch(() => active && report("error"));
    return () => {
      active = false;
    };
  }, [open, path]);
  return (
    <details className="talent" onToggle={(e) => expand(e.currentTarget.open)}>
      <summary>{t("Kosten pro Bewerbung", "Cost per application")}</summary>
      {open && data && (
        <>
          <p>
            {data.amount ?? "—"} {data.currency} / {data.applications}{" "}
            {t("Eingänge", "submissions")} ·
            <strong>
              {" "}
              {data.average ?? "—"} {data.currency}
            </strong>
          </p>
          {data.owner && (
            <form
              key={data.version}
              onSubmit={async (e) => {
                e.preventDefault();
                const amount = new FormData(e.currentTarget).get("amount");
                report("busy");
                try {
                  set(
                    await api<Cost>(path, {
                      version: data.version,
                      amount,
                      currency: data.currency,
                    }),
                  );
                  report("saved");
                } catch {
                  report("error");
                }
              }}
            >
              <label>
                {t(
                  "Gesamtausgaben für diese Stelle",
                  "Total spend attributed to this role",
                )}{" "}
                ({data.currency})
                <input
                  required
                  name="amount"
                  type="number"
                  step="0.01"
                  min="0"
                  max="9999999999.99"
                  defaultValue={data.amount ?? ""}
                />
              </label>
              <button disabled={status === "busy"}>
                {t("Ausgaben speichern", "Save spend")}
              </button>
            </form>
          )}
        </>
      )}
      {status === "error" && (
        <p role="alert">{t("Bitte erneut öffnen", "Reopen to refresh")}</p>
      )}
      {status === "saved" && <p role="status">{t("Gespeichert", "Saved")}</p>}
    </details>
  );
}
