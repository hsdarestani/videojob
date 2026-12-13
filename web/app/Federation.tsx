import { useEffect, useState } from "react";
import { api } from "./api";

type Status = {
  linked: string[];
  state: null | "verified" | "pending" | "revoked";
  challenge?: string;
  signed_in?: boolean;
};
export function Federation({
  en,
  login,
}: {
  en: boolean;
  login?: () => Promise<void>;
}) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [state, set] = useState<Status>(),
    [busy, wait] = useState(false),
    [error, tell] = useState(false),
    [provider, select] = useState("apple"),
    [challenge, show] = useState("");
  const path = "identity/fixture/";
  useEffect(() => {
    if (process.env.NEXT_PUBLIC_IDENTITY_FIXTURE === "1")
      api<Status>(path)
        .then(set)
        .catch(() => {});
  }, []);
  if (!state) return null;
  async function run(action: string, password?: string, proof?: string) {
    wait(true);
    tell(false);
    try {
      const result = await api<Status>(path, {
        provider,
        action,
        password,
        proof,
        consent: true,
      });
      show(result.challenge || "");
      if (result.signed_in) await login?.();
      else if (!result.challenge) set(result);
    } catch {
      tell(true);
      show("");
    } finally {
      wait(false);
    }
  }
  const linked = state.linked.includes(provider);
  return (
    <details className="hub">
      <summary>{t("Lokaler Identitätstest", "Local identity test")}</summary>
      <p>
        {t(
          "Nur Testdaten. Kein echter Anbieterdienst.",
          "Synthetic data only. No live provider.",
        )}
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const fields = new FormData(e.currentTarget);
          run(
            linked ? "unlink" : challenge ? "finish" : "start",
            String(fields.get("password") || ""),
            String(fields.get("proof") || ""),
          );
          e.currentTarget.reset();
        }}
      >
        <label>
          {t("Anbieter", "Provider")}
          <select
            disabled={busy}
            value={provider}
            onChange={(e) => {
              select(e.target.value);
              show("");
            }}
          >
            <option value="apple">Apple</option>
            <option value="google">Google</option>
          </select>
        </label>
        {!login && (
          <label>
            {t("Aktuelles Passwort", "Current password")}
            <input
              type="password"
              autoComplete="current-password"
              name="password"
              maxLength={128}
              required
            />
          </label>
        )}
        {challenge && (
          <>
            <p>{t("Testanfrage · 3 Minuten", "Test challenge · 3 minutes")}</p>
            <code style={{ overflowWrap: "anywhere" }}>{challenge}</code>
            <label>
              {t("Signierter Testnachweis", "Signed test proof")}
              <input
                name="proof"
                autoComplete="off"
                required
                maxLength={2048}
              />
            </label>
          </>
        )}
        <button disabled={busy}>
          {linked
            ? t("Verknüpfung lösen", "Unlink")
            : !challenge
              ? t("Testanfrage starten", "Start challenge")
              : login
                ? t("Testanmeldung", "Test sign in")
                : t("Verknüpfen", "Link")}
        </button>
      </form>
      {!login && (
        <>
          <p role="status">
            {t("Testabzeichen", "Test badge")} ·{" "}
            {state.state
              ? {
                  verified: t("Bestätigt", "Verified"),
                  pending: t("In Prüfung", "Pending"),
                  revoked: t("Entzogen", "Revoked"),
                }[state.state]
              : t("Nicht beantragt", "Not requested")}
          </p>
          {state.state === "pending" || state.state === "verified" ? (
            <button disabled={busy} onClick={() => run("withdraw")}>
              {t("Zustimmung widerrufen", "Withdraw consent")}
            </button>
          ) : (
            <button disabled={busy} onClick={() => run("request")}>
              {t(
                "Prüfung und Abzeichen im sichtbaren Profil erlauben",
                "Allow review and badge on my visible profile",
              )}
            </button>
          )}
          <button
            disabled={busy}
            onClick={() =>
              api<Status>(path)
                .then(set)
                .catch(() => tell(true))
            }
          >
            {t("Status aktualisieren", "Refresh status")}
          </button>
        </>
      )}
      {error && (
        <p role="alert">
          {t(
            "Test fehlgeschlagen. Bitte erneut versuchen.",
            "Test failed. Please retry.",
          )}
        </p>
      )}
    </details>
  );
}
