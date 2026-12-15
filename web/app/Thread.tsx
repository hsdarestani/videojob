import { displayName } from "./display";
import { useEffect, useRef, useState, useLayoutEffect } from "react";
import {
  ArrowLeft,
  Plus,
  Send,
  CalendarDays,
  LockKeyhole,
  FileText,
} from "lucide-react";
import { api, Application, Message } from "./api";
import { Skeleton } from "./surfaces";

export function participant(a: Application, employer: boolean, en: boolean) {
  return !employer
    ? displayName(a.company)
    : a.anonymous
      ? en
        ? "Anonymous"
        : "Anonym"
      : displayName([a.profile.preferences?.first_name, a.profile.preferences?.last_name].filter(Boolean).join(" ")) || a.profile.profession || (en ? "Applicant" : "Bewerberprofil");
}
export function Avatar({ a, employer }: { a: Application; employer: boolean }) {
  const [failed, fail] = useState("");
  const photo = employer ? a.photo : a.logo;
  return (
    <span className="portrait" aria-hidden>
      {photo && photo !== failed ? (
        <img
          onError={() => fail(photo)}
          src={"/api/assets/" + photo + "/image.jpg"}
          alt=""
        />
      ) : (
        Array.from(participant(a, employer, false))[0]?.toUpperCase()
      )}
    </span>
  );
}
export function Thread({
  id,
  employer,
  en,
  status,
  instant,
  close,
}: {
  id: number;
  employer: boolean;
  en: boolean;
  status: Record<string, string>;
  instant: (s: string) => string | null;
  close: () => void;
}) {
  const t = (de: string, eng: string) => (en ? eng : de),
    locale = en ? "en-GB" : "de-DE";
  const root = "applications/" + id + "/messages/";
  const dialog = useRef<HTMLDialogElement>(null),
    log = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const [a, set] = useState<Application>(),
    [messages, read] = useState<Message[]>([]),
    [more, older] = useState(false),
    [error, fail] = useState(false),
    [problem, warn] = useState(""),
    [busy, wait] = useState(false),
    [mode, choose] = useState("chat"),
    [safety, review] = useState<"report" | "block" | "">(""),
    [reported, setReported] = useState(false),
    [reason, explain] = useState(""),
    [menu, toggle] = useState(false);
  const [drafts, write] = useState<Record<string, string>>({}),
    draft = drafts[mode] || "";
  const request = useRef(""),
    last = useRef(0),
    seq = useRef(0),
    pinned = useRef(true),
    anchor = useRef(0),
    pending = useRef(false);
  async function refresh(before?: number) {
    const turn = ++seq.current;
    try {
      const [rows, chunk] = await Promise.all([
        api<Application[]>("applications/?application=" + id),
        api<Message[]>(
          root + "?limit=41" + (before ? "&before=" + before : ""),
        ),
      ]);
      if (turn !== seq.current) return;
      if (rows[0]?.id !== id) {
        set(undefined);
        read([]);
        fail(true);
        return;
      }
      const page = chunk.slice(-40);
      const area = log.current;
      if (before && area) anchor.current = area.scrollHeight - area.scrollTop;
      if (
        before ||
        messages.length <= 40 ||
        !messages.some((m) => m.id === page[0]?.id)
      )
        older(chunk.length > 40);
      const reset =
        a?.status !== rows[0].status &&
        rows[0].status === "withdrawn" &&
        employer;
      read((prev) => {
        if (reset) return page;
        if (
          !before &&
          !prev.some((m) => m.id === page[0]?.id) &&
          chunk.length > 40
        )
          return page;
        if (before)
          return [
            ...page,
            ...prev.filter((item) => !page.some((x) => x.id === item.id)),
          ];
        if (!page.length) return [];
        return [...prev.filter((m) => m.id < page[0].id), ...page];
      });
      set(rows[0]);
      fail(false);
      const latest = page.filter((m) => m.kind !== "note").at(-1);
      if (
        !before &&
        latest &&
        rows[0].unread &&
        pinned.current &&
        document.visibilityState === "visible" &&
        latest.id > last.current
      ) {
        await api(root, { read: latest.id })
          .then(() => {
            last.current = latest.id;
          })
          .catch(() => {});
      }
    } catch {
      if (turn === seq.current) {
        fail(true);
        if (navigator.onLine) {
          set(undefined);
          read([]);
        }
      }
    }
  }
  const sync = useRef(refresh);
  sync.current = refresh;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const viewport = window.visualViewport;
    const size = () => {
      el.style.setProperty(
        "--screen",
        (viewport?.height || innerHeight) + "px",
      );
      el.style.top = (viewport?.offsetTop || 0) + "px";
    };
    size();
    viewport?.addEventListener("resize", size);
    viewport?.addEventListener("scroll", size);
    const resume = () => {
      if (
        document.visibilityState === "visible" &&
        navigator.onLine &&
        !pending.current
      )
        void sync.current();
    };
    void sync.current();
    // A browser can emit online before the transport is ready. Reconcile
    // again after that transition, even if a stale initial GET succeeded.
    let recovery: ReturnType<typeof setTimeout>;
    const reconnect = () => {
      clearTimeout(recovery);
      resume();
      recovery = setTimeout(resume, 1200);
    };
    const timer = setInterval(resume, 8000);
    window.addEventListener("online", reconnect);
    window.addEventListener("videojob:conversation", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      ++seq.current;
      clearInterval(timer);
      clearTimeout(recovery);
      window.removeEventListener("online", reconnect);
      window.removeEventListener("videojob:conversation", resume);
      document.removeEventListener("visibilitychange", resume);
      viewport?.removeEventListener("resize", size);
      viewport?.removeEventListener("scroll", size);
      el.close();
    };
  }, []);
  useLayoutEffect(() => {
    const el = log.current;
    if (!el) return;
    if (anchor.current) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = 0;
    } else if (pinned.current) el.scrollTop = el.scrollHeight;
  }, [messages, mode, menu]);
  async function perform(data: object, path = root, send = false) {
    if (pending.current) return;
    pending.current = true;
    wait(true);
    warn("");
    try {
      await api(path, data);
      if (path.endsWith("/report/")) {
        setReported(true);
        review("");
        explain("");
        requestAnimationFrame(() => input.current?.focus());
        return;
      }
      if (path.endsWith("/reveal/")) {
        await refresh();
        return;
      }
      if (path !== root) {
        close();
        return;
      }
      if (send) {
        write((d) => ({ ...d, [mode]: "" }));
        request.current = "";
        choose("chat");
        pinned.current = true;
      }
      await refresh();
    } catch {
      warn(
        t(
          "Aktion fehlgeschlagen. Prüfe deine Angaben und versuche es erneut.",
          "Action failed. Check the details and try again.",
        ),
      );
    } finally {
      pending.current = false;
      wait(false);
      if (send) requestAnimationFrame(() => input.current?.focus());
    }
  }
  const active = a && !["closed", "withdrawn", "rejected"].includes(a.status);
  const events = [
    ...messages.map((m) => ({ at: m.created, m, label: "" })),
    ...(a?.history || []).map((h) => ({
      at: h.at,
      m: undefined,
      label: en ? h.status.replaceAll("_", " ") : status[h.status],
    })),
  ].sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  const day = (at: string) =>
    new Date(at).toLocaleDateString(locale, {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  const time = (at: string) =>
    new Date(at).toLocaleTimeString(locale, { timeStyle: "short" });
  return (
    <dialog
      ref={dialog}
      className="thread"
      aria-label={t("Unterhaltung", "Conversation")}
      onCancel={(e) => {
        e.preventDefault();
        if (safety) { if (!busy) review(""); }
        else if (menu) toggle(false);
        else close();
      }}
    >
      <div className="threadHead">
        <button aria-label={t("Zurück", "Back")} onClick={close}>
          <ArrowLeft />
        </button>
        {a && (
          <>
            <Avatar a={a} employer={employer} />
            <div>
              <strong>{participant(a, employer, en)}</strong>
              <span>
                {displayName(a.job)} · {a.city}
              </span>
            </div>
          </>
        )}
      </div>
      <div
        className="chatLog"
        role="log"
        ref={log}
        onScroll={(e) => {
          const el = e.currentTarget;
          pinned.current =
            el.scrollHeight - el.scrollTop - el.clientHeight < 60;
        }}
      >
        {a?.status==="match" && !more && (
          <section className="matchIntro">
            <strong>{t("Es ist ein Match!","It's a match!")}</strong>
            <p>{displayName(a.job)} · {participant(a,employer,en)}</p>
            {a.anonymous && (employer
              ? <p>{t("Der Chat startet nach der Profilfreigabe.","Chat opens once the candidate shares their profile.")}</p>
              : <button disabled={busy} onClick={()=>{
                if(confirm(t("E-Mail, Beruf, Ort und gespeicherte Profildaten mit "+a.company+" teilen?","Share email, role, city and saved profile details with "+a.company+"?")))
                  void perform({consent:true},"applications/"+id+"/reveal/");
              }}>{t("Profil freigeben und chatten","Share profile and chat")}</button>)}
          </section>
        )}
        {!a && !error && <Skeleton label={t("Chat laden", "Loading chat")} />}
        {more && (
          <button disabled={busy} onClick={() => void refresh(messages[0]?.id)}>
            {t("Ältere Nachrichten", "Older messages")}
          </button>
        )}
        {events.map(({ at, m, label }, i) => {
          const prev = events[i - 1],
            split = !prev || day(prev.at) !== day(at);
          const group =
            !split &&
            m &&
            prev.m &&
            m.mine === prev.m.mine &&
            m.kind === prev.m.kind &&
            Date.parse(at) - Date.parse(prev.at) < 300000;
          return (
            <div key={m ? "m" + m.id : "event" + i}>
              {split && <div className="day">{day(at)}</div>}
              {!m ? (
                <div className="event">
                  {label} · {time(at)}
                </div>
              ) : (
                <div
                  className={
                    "bubble " +
                    (m.mine ? "out " : "") +
                    (group ? "group " : "") +
                    m.kind
                  }
                >
                  {m.kind === "note" && (
                    <strong>
                      <LockKeyhole size={15} />{" "}
                      {t("Interne Notiz", "Team note")}
                    </strong>
                  )}
                  {m.starts && (
                    <strong>
                      <CalendarDays size={16} /> {t("Gespräch", "Interview")} ·{" "}
                      {m.meeting === "phone"
                        ? t("Telefon", "Phone")
                        : m.meeting === "onsite"
                          ? t("Vor Ort", "On site")
                          : "Video"}
                    </strong>
                  )}
                  <div>{m.text}</div>
                  {m.starts && (
                    <>
                      <p>
                        {new Date(m.starts).toLocaleString(locale, {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                        {m.ends && " – " + time(m.ends)} ·{" "}
                        {Intl.DateTimeFormat().resolvedOptions().timeZone}
                      </p>
                      {m.cancelled ? (
                        t("Abgesagt", "Cancelled")
                      ) : (
                        <>
                          {" "}
                          {m.accepted && t("Bestätigt", "Confirmed")}
                          {active && Date.parse(m.starts) > Date.now() && (
                            <>
                              {m.can_accept && !m.accepted && (
                                <button
                                  disabled={busy}
                                  onClick={() => void perform({ accept: m.id })}
                                >
                                  {t("Zusagen", "Accept")}
                                </button>
                              )}
                              {m.can_cancel && (
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    confirm(
                                      t("Termin absagen?", "Cancel interview?"),
                                    ) && void perform({ cancel: m.id })
                                  }
                                >
                                  {t("Absagen", "Cancel")}
                                </button>
                              )}
                            </>
                          )}
                        </>
                      )}
                    </>
                  )}
                  <time dateTime={at}>{time(at)}</time>
                </div>
              )}
            </div>
          );
        })}
        {a && !messages.length && active && !a.anonymous && (
          <p className="day">
            {t("Schreib die erste Nachricht.", "Start the conversation.")}
          </p>
        )}
      </div>
      {error && (
        <button onClick={() => void refresh()}>
          {t(
            "Verbindung prüfen · Erneut versuchen",
            "Check connection · Retry",
          )}
        </button>
      )}
      {problem && <div role="alert">{problem}</div>}
      {a && (
        <div className="compose">
          {menu && (
            <div className="threadMenu">
              {active &&
                !a.anonymous &&
                ![
                  "offer",
                  "negotiation",
                  "contract_received",
                  "signed",
                  "hired",
                ].includes(a.status) && (
                  <button
                    onClick={() => {
                      choose("interview");
                      toggle(false);
                    }}
                  >
                    <CalendarDays size={18} />
                    {t("Termin vorschlagen", "Suggest interview")}
                  </button>
                )}
              {active && employer && (
                <button
                  onClick={() => {
                    choose("note");
                    toggle(false);
                  }}
                >
                  <LockKeyhole size={18} />
                  {t("Interne Notiz", "Team note")}
                </button>
              )}
              {a.documents.map((doc, i) => (
                <a key={doc} href={"/api/assets/" + doc + "/document.pdf"}>
                  <FileText size={18} />
                  {t("Dokument", "Document")} {i + 1} · PDF
                </a>
              ))}
              {!employer && (
                <>
                  <button disabled={busy} onClick={() => {review("report");toggle(false);setReported(false)}}>
                    {t("Stelle melden", "Report job")}
                  </button>
                  <button disabled={busy} onClick={() => {review("block");toggle(false)}}>
                    {t("Firma blockieren", "Block company")}
                  </button>
                </>
              )}
            </div>
          )}
          {reported && <p role="status">{t("Danke, die Meldung wurde übermittelt.", "Thank you. Your report was submitted.")}</p>}
          {safety && !employer && (
            <form onSubmit={event => {
              event.preventDefault();
              if (safety === "block") void perform({ enabled:true }, "companies/" + a.company_id + "/block/");
              else if (reason.trim()) void perform({ reason:reason.trim() }, "jobs/" + a.job_id + "/report/");
            }}>
              {safety === "report" ? (
                <label>{t("Grund für die Meldung", "Reason for reporting")}
                  <textarea autoFocus required rows={3} maxLength={1000} value={reason} disabled={busy}
                    onChange={event => explain(event.target.value)} />
                </label>
              ) : <p>{a.company} · {t("Nach der Blockierung hat diese Firma keinen Zugriff mehr auf deine Bewerbung.", "Blocking this company removes its access to your application.")}</p>}
              <div className="row">
                <button type="button" autoFocus={safety==="block"} disabled={busy} onClick={() => {
                  review(""); explain(""); warn(""); input.current?.focus();
                }}>{t("Abbrechen", "Cancel")}</button>
                <button className="primary" disabled={busy || (safety==="report" && !reason.trim())}>
                  {safety==="report" ? t("Meldung senden","Submit report") : t("Blockieren","Block")}
                </button>
              </div>
            </form>
          )}
          <div hidden={!!safety}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft.trim() || busy) return;
              const data = Object.fromEntries(new FormData(e.currentTarget));
              if (mode === "interview") {
                const starts = instant(String(data.starts));
                if (!starts) {
                  warn(
                    t(
                      "Bitte eindeutige Ortszeit wählen.",
                      "Choose an unambiguous local time.",
                    ),
                  );
                  return;
                }
                void perform(
                  {
                    ...data,
                    starts,
                    minutes: Number(data.minutes),
                    kind: mode,
                    text: draft,
                  },
                  root,
                  true,
                );
              } else {
                if (mode === "chat") request.current ||= crypto.randomUUID();
                void perform(
                  {
                    kind: mode,
                    text: draft,
                    ...(mode === "chat" ? { request_id: request.current } : {}),
                  },
                  root,
                  true,
                );
              }
            }}
          >
            {mode !== "chat" && (
              <button
                type="button"
                disabled={busy}
                onClick={() => choose("chat")}
              >
                {mode === "note"
                  ? t("Nur fürs Team", "Team only")
                  : t("Termin", "Interview")}{" "}
                · {t("Abbrechen", "Cancel")}
              </button>
            )}
            {mode === "interview" && (
              <div className="schedule">
                <label>
                  {Intl.DateTimeFormat().resolvedOptions().timeZone}
                  <input type="datetime-local" required name="starts" />
                </label>
                <label>
                  {t("Minuten", "Minutes")}
                  <input
                    type="number"
                    required
                    name="minutes"
                    min={5}
                    max={480}
                    defaultValue={30}
                  />
                </label>
                <select name="meeting" aria-label={t("Format", "Format")}>
                  <option value="video">Video</option>
                  <option value="phone">{t("Telefon", "Phone")}</option>
                  <option value="onsite">{t("Vor Ort", "On site")}</option>
                </select>
              </div>
            )}
            <div className="line">
              <button
                type="button"
                aria-expanded={menu}
                disabled={busy}
                aria-label={t("Aktionen", "Actions")}
                onClick={() => toggle(!menu)}
              >
                <Plus />
              </button>
              {active && (!a.anonymous || mode === "note") ? (
                <>
                  <textarea
                    rows={1}
                    maxLength={2000}
                    ref={input}
                    readOnly={busy}
                    aria-label={t("Nachricht", "Message")}
                    placeholder={
                      mode === "interview"
                        ? t("Ort oder Link", "Location or link")
                        : mode === "note"
                          ? t("Interne Notiz", "Team note")
                          : t("Nachricht", "Message")
                    }
                    value={draft}
                    onChange={(e) => {
                      const text = e.target.value;
                      write((d) => ({ ...d, [mode]: text }));
                      if (mode === "chat") request.current = "";
                      warn("");
                    }}
                  />
                  <button
                    className="primary"
                    aria-label={t("Senden", "Send")}
                    disabled={busy || !draft.trim()}
                  >
                    {busy ? "…" : <Send size={20} />}
                  </button>
                </>
              ) : (
                <span>
                  {a.anonymous
                    ? t(
                        "Profilfreigabe erforderlich",
                        "Profile sharing required",
                      )
                    : t("Chat geschlossen", "Chat closed")}
                </span>
              )}
            </div>
          </form>
          </div>
        </div>
      )}
    </dialog>
  );
}
