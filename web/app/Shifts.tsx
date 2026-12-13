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
type Row = { id: number; confirmed: boolean; application: number | null };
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
        {employer && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const d = new FormData(e.currentTarget);
              void run(async () => {
                const starts = localInstant(String(d.get("starts"))),
                  ends = localInstant(String(d.get("ends")));
                if (!starts || !ends) throw Error();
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
          <section key={s.id}>
            <p>
              {new Date(s.starts).toLocaleString()} –{" "}
              {new Date(s.ends).toLocaleString()} · {s.occupied ?? 0}/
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
                    window.confirm(t("Aktion bestätigen?", "Confirm action?"))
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
              requests.map((r) => (
                <p key={r.id}>
                  #{r.id} · {r.application ? "#" + r.application : ""} ·{" "}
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
          </section>
        ))}
        {rows?.length === 0 && <p>{t("Keine Schichten", "No shifts")}</p>}
        {notice && <p role="status">{notice}</p>}
      </fieldset>
    </details>
  );
}
