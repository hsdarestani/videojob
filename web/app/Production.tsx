import { useEffect, useState } from "react";
import { api, Company } from "./api";
type Order = {
  id: number;
  brief: string;
  quote: string;
  accepted: string | null;
  cancelled: string | null;
  delivered: string | null;
  video_id: string | null;
};
export function Production({ company, en }: { company: Company; en: boolean }) {
  const [rows, set] = useState<Order[]>(),
    [busy, wait] = useState(false),
    [error, tell] = useState(false),
    [access, setAccess] = useState<{ company: number; available: boolean; fixture: boolean }>();
  useEffect(() => {
    set(undefined);
    tell(false);
    if (!company.approved || !company.owner) return;
    let active = true;
    void api<{ available: boolean; fixture: boolean }>(`production/${company.id}/?availability=1`)
      .then(result => { if (active) setAccess({ company: company.id, ...result }); })
      .catch(() => { if (active) setAccess(undefined); });
    return () => { active = false; };
  }, [company.approved, company.owner, company.id]);
  if (!company.approved || !company.owner || access?.company !== company.id || !access.available) return null;
  const t = (de: string, eng: string) => (en ? eng : de);
  async function run(body?: object) {
    wait(true);
    tell(false);
    try {
      set(
        (await api<{ orders: Order[] }>("production/" + company.id + "/", body))
          .orders,
      );
    } catch {
      tell(true);
    } finally {
      wait(false);
    }
  }
  return (
    <details
      className="hub"
      onToggle={(e) => {
        if (e.currentTarget.open) run();
      }}
    >
      <summary>
        {t("Videoproduktion", "Video production")} · {company.name}
      </summary>
      <p>{access.fixture
        ? t("Nur Testdaten. Keine Zahlung.", "Test data only. No charges.")
        : t("Prüfe Leistungsumfang und Preis, bevor du das Angebot annimmst.", "Review the scope and price before accepting a quote.")}</p>
      <button disabled={busy} onClick={() => run()}>
        {t("Aufträge aktualisieren", "Refresh orders")}
      </button>
      {rows && !rows.some((o) => !o.cancelled && !o.delivered) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run({
              action: "create",
              brief: new FormData(e.currentTarget).get("brief"),
            });
          }}
        >
          <label>
            {t("Projektbeschreibung", "Production brief")}
            <textarea name="brief" required maxLength={1000} />
          </label>
          <button disabled={busy}>
            {t("Angebot anfordern", "Request quote")}
          </button>
        </form>
      )}
      {rows?.map((o) => (
        <section key={o.id}>
          <h4>
            #{o.id} · {o.brief}
          </h4>
          {o.quote && (
            <p>
              {t("Angebot", "Quote")} · {o.quote}
            </p>
          )}
          {o.cancelled ? (
            <p>{t("Storniert", "Cancelled")}</p>
          ) : o.delivered ? (
            <>
              <p>
                {t("Geliefert", "Delivered")} ·{" "}
                {new Date(o.delivered).toLocaleString()}
              </p>
              {o.video_id ? (
                <>
                  <a
                    href={"/api/assets/" + o.video_id + "/thumbnail.jpg"}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t("Vorschau", "Preview")}
                  </a>
                  <p>
                    {t(
                      "Zur Freigabe die Seite neu laden und die Medien prüfen.",
                      "Reload and review your media before approving.",
                    )}
                  </p>
                </>
              ) : (
                t("Video entfernt", "Video removed")
              )}
            </>
          ) : o.accepted ? (
            <p>
              {t("Angenommen", "Accepted")} ·{" "}
              {new Date(o.accepted).toLocaleString()}
            </p>
          ) : (
            <>
              {o.quote && (
                <button
                  disabled={busy}
                  onClick={() =>
                    window.confirm(o.quote) &&
                    run({
                      action: "accept",
                      id: o.id,
                      quote: o.quote,
                      consent: true,
                    })
                  }
                >
                  {t("Angebot annehmen", "Accept quote")}
                </button>
              )}
              <button
                disabled={busy}
                onClick={() => run({ action: "cancel", id: o.id })}
              >
                {t("Anfrage stornieren", "Cancel request")}
              </button>
            </>
          )}
        </section>
      ))}
      {error && (
        <p role="alert">
          {t(
            "Auftrag nicht verfügbar. Bitte aktualisieren.",
            "Order unavailable. Please refresh.",
          )}
        </p>
      )}
    </details>
  );
}
