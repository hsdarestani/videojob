import { useState, useRef } from "react";
import { api } from "./api";
import { localInstant } from "./inbox";
type Shift = {
  id: number;
  starts: string;
  ends: string;
  capacity: number;
  direct: boolean;
  reserved?: boolean;
  confirmed?: boolean;
  occupied?: number;
};
type Row = {
  profession?: string;
  created: string;
  id: number;
  confirmed: boolean;
  application: number | null;
};
export function Shifts({
  job,
  en,
  employer,
  applicationEligible = false,
}: {
  job: number;
  en: boolean;
  employer: boolean;
  applicationEligible?: boolean;
}) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const locale = en ? "en-GB" : "de-DE";
  const stamp = (date: string) =>
    new Date(date).toLocaleString(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    });
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [rows, set] = useState<Shift[]>(),
    [requests, read] = useState<Row[]>([]),
    [active, select] = useState(0),
    [busy, wait] = useState(false),
    [notice, tell] = useState("");
  const lock = useRef(false);
  const load = async () => set(await api<Shift[]>("jobs/" + job + "/shifts/"));
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    tell("");
    try {
      await fn();
    } catch {
      tell(
        t("Schicht oder Aktion nicht verfügbar", "Shift or action unavailable"),
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <details
      onToggle={(e) => {
        if (e.currentTarget.open) void run(load);
        else {
          set(undefined);
          select(0);
          read([]);
        }
      }}
    >
      <summary>{t("Schichten", "Shifts")}</summary>
      <fieldset disabled={busy}>
        <p>
          {t("Zeitzone", "Time zone")} · {zone}
        </p>
        {employer && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              void run(async () => {
                const starts = localInstant(String(d.get("starts"))),
                  ends = localInstant(String(d.get("ends")));
                if (
                  !starts ||
                  !ends ||
                  Date.parse(starts) <= Date.now() ||
                  Date.parse(ends) <= Date.parse(starts)
                ) {
                  tell(
                    t(
                      "Wähle einen zukünftigen Beginn und ein späteres Ende. Prüfe die Zeitumstellung.",
                      "Choose a future start and a later end. Check for clock changes.",
                    ),
                  );
                  return;
                }
                await api("jobs/" + job + "/shifts/", {
                  starts,
                  ends,
                  capacity: Number(d.get("capacity")),
                  direct: d.has("direct"),
                });
                await load();
              });
            }}
          >
            <label>
              {t("Schichtbeginn", "Shift start")}
              <input type="datetime-local" name="starts" required />
            </label>
            <label>
              {t("Schichtende", "Shift end")}
              <input type="datetime-local" name="ends" required />
            </label>
            <label>
              {t("Schichtkapazität", "Shift capacity")}
              <input
                type="number"
                min={1}
                max={500}
                defaultValue={1}
                name="capacity"
                required
              />
            </label>
            <label>
              <input type="checkbox" name="direct" defaultChecked />
              {t("Direkte Buchung", "Direct booking")}
            </label>
            <button>{t("Schicht erstellen", "Create shift")}</button>
          </form>
        )}
        <button onClick={() => void run(load)}>
          {t("Schichten aktualisieren", "Refresh shifts")}
        </button>
        {rows?.map((s) => (
          <section key={s.id} className="shiftWindow">
            <progress
              aria-label={t("Belegte Plätze", "Filled places")}
              value={s.occupied ?? 0}
              max={s.capacity}
            />
            <strong>
              {(s.occupied ?? 0) >= s.capacity
                ? t("Ausgebucht", "Full")
                : t("Freie Plätze", "Places left") +
                  " · " +
                  (s.capacity - (s.occupied ?? 0))}
            </strong>
            <p>
              {stamp(s.starts)} – {stamp(s.ends)} · {s.occupied ?? 0}/
              {s.capacity} ·{" "}
              {s.direct
                ? t("Direkt", "Direct")
                : t("Mit Bewerbung", "With application")}
            </p>
            {employer ? (
              <button
                onClick={() =>
                  void run(async () => {
                    read(await api<Row[]>("shifts/" + s.id + "/requests/"));
                    select(s.id);
                  })
                }
              >
                {t("Anfragen anzeigen", "View requests")}
              </button>
            ) : !s.direct && !s.reserved && !applicationEligible ? (
              <p>
                {t(
                  "Mit einer aktiven, nicht anonymen Bewerbung kannst du diese Schicht anfragen.",
                  "An active application with your identity shared is required to request this shift.",
                )}
              </p>
            ) : (
              <button
                disabled={
                  s.direct && !s.reserved && (s.occupied ?? 0) >= s.capacity
                }
                onClick={() => {
                  if (
                    window.confirm(
                      (s.reserved
                        ? t("Buchung stornieren?", "Cancel reservation?")
                        : s.direct
                          ? t("Schicht buchen?", "Book shift?")
                          : t("Schicht anfragen?", "Request shift?")) +
                        " " +
                        stamp(s.starts) +
                        " – " +
                        stamp(s.ends) +
                        " · " +
                        zone,
                    )
                  )
                    void run(async () => {
                      await api(
                        "shifts/" + s.id + "/reserve/",
                        s.reserved ? undefined : { consent: true },
                        s.reserved ? "DELETE" : "POST",
                      );
                      await load();
                    });
                }}
              >
                {s.reserved
                  ? t("Stornieren", "Cancel")
                  : s.direct
                    ? t("Buchen", "Book")
                    : t("Anfragen", "Request")}
              </button>
            )}
            {!employer && s.reserved && (
              <p>
                {s.confirmed
                  ? t("Bestätigt", "Confirmed")
                  : t("Ausstehend", "Pending")}
              </p>
            )}
            {active === s.id &&
              requests.map((r, i) => (
                <p key={r.id}>
                  {r.profession || t("Anfrage", "Request") + " " + (i + 1)} ·{" "}
                  {stamp(r.created)} ·{" "}
                  {r.application && (
                    <a href={"#chat=" + r.application}>
                      {t("Chat öffnen", "Open conversation")}
                    </a>
                  )}{" "}
                  {r.confirmed
                    ? t("Bestätigt", "Confirmed")
                    : t("Ausstehend", "Pending")}
                  {!r.confirmed &&
                    ["confirm", "decline"].map((action) => (
                      <button
                        key={action}
                        onClick={() => {
                          if (
                            window.confirm(
                              t(
                                "Entscheidung bestätigen?",
                                "Confirm decision?",
                              ),
                            )
                          )
                            void run(async () => {
                              read(
                                await api<Row[]>(
                                  "shifts/" + s.id + "/requests/",
                                  { action, reservation: r.id, consent: true },
                                ),
                              );
                              await load();
                            });
                        }}
                      >
                        {action === "confirm"
                          ? t("Bestätigen", "Confirm")
                          : t("Ablehnen", "Decline")}
                      </button>
                    ))}
                </p>
              ))}
            {active === s.id && !requests.length && (
              <p>{t("Noch keine Anfragen", "No requests yet")}</p>
            )}
          </section>
        ))}
        {rows?.length === 0 && <p>{t("Keine Schichten", "No shifts")}</p>}
        {notice && <p role="status">{notice}</p>}
      </fieldset>
    </details>
  );
}

type Booking = Pick<Shift,"id"|"starts"|"ends"|"confirmed"> & {
  company:string|null; job:string|null; city:string|null;
};
export function MyShifts({en}:{en:boolean}){
  const [rows,set]=useState<Booking[]>(),[busy,wait]=useState(false),[error,fail]=useState(false);
  const lock=useRef(false);
  const t=(de:string,eng:string)=>en?eng:de;
  const date=new Intl.DateTimeFormat(en?"en-GB":"de-DE",{dateStyle:"medium",timeStyle:"short"});
  async function load(cancel?:Booking){
    if(lock.current)return;
    if(cancel&&!confirm(t("Schicht stornieren?","Cancel this shift?")+"\n"+date.format(new Date(cancel.starts))))return;
    lock.current=true;wait(true);fail(false);
    try{
      if(cancel)await api("shifts/"+cancel.id+"/reserve/",undefined,"DELETE");
      set(await api<Booking[]>("shifts/mine/"));
    }catch{set(undefined);fail(true)}
    finally{wait(false);lock.current=false}
  }
  return <details onToggle={e=>{if(e.currentTarget.open)void load()}}>
    <summary>{t("Meine Schichten","My shifts")}</summary>
    {busy&&<p role="status">{t("Wird aktualisiert…","Refreshing…")}</p>}
    {error&&<button onClick={()=>load()}>{t("Buchungen erneut laden","Reload bookings")}</button>}
    {rows?.length===0&&<p role="status">{t("Keine bevorstehenden Schichten","No upcoming shifts")}</p>}
    {!!rows?.length&&<p>{date.resolvedOptions().timeZone}</p>}
    {rows?.map(row=><article className="myShift" key={row.id}>
      <strong>{row.job||t("Stelle nicht mehr verfügbar","Listing no longer available")}</strong>
      {row.company&&<span>{row.company} · {row.city}</span>}
      <span>{date.formatRange(new Date(row.starts),new Date(row.ends))}</span>
      <span>{row.confirmed?t("Bestätigt","Confirmed"):t("Angefragt","Requested")}</span>
      <button disabled={busy} onClick={()=>load(row)}>{t("Stornieren","Cancel booking")}</button>
    </article>)}
  </details>;
}
