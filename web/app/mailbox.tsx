import { useEffect, useState } from "react";
import { api } from "./api";
type Mode = "reset" | "verify";
export type EnrollmentPolicy = {
  version: string;
  privacy_url: string;
  terms_url: string;
};
type Props = {
  en: boolean;
  local: () => void;
  onVerified: () => Promise<void>;
  notify: (msg: string) => void;
};
export function Mailbox({ en, local, onVerified, notify }: Props) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [mode, choose] = useState<Mode>(),
    [token, hold] = useState(""),
    [busy, wait] = useState(false),
    [available, enable] = useState(false),
    [policy, setPolicy] = useState<EnrollmentPolicy>(),
    [sent, done] = useState(false);
  useEffect(() => {
    function consume() {
      const link = location.hash.match(
        /^#(reset|verify)=([A-Za-z0-9._-]{1,1000})$/,
      );
      if (!link) return;
      history.replaceState(null, "", location.pathname);
      done(false);
      hold(link[2]);
      choose(link[1] as Mode);
    }
    consume();
    window.addEventListener("hashchange", consume);
    api<{ email_links: boolean; local_signup: boolean; policy?: EnrollmentPolicy }>("identity/options/")
      .then((result) => {
        if (result.local_signup) local();
        setPolicy(result.policy);
        enable(result.email_links);
      })
      .catch(() => {});
    return () => window.removeEventListener("hashchange", consume);
  }, []);
  if (!available) return null;
  const reset = mode === "reset";
  const back = () => {
    hold("");
    choose(undefined);
    done(false);
  };
  return (
    <>
      <div className="row">
        <button onClick={() => choose("verify")}>
          {t("Neu registrieren", "Register")}
        </button>
        <button onClick={() => choose("reset")}>
          {t("Passwort vergessen?", "Forgot password?")}
        </button>
      </div>
      {mode && (
        <dialog
          className="overlay"
          aria-labelledby="mail-title"
          onCancel={back}
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
        >
          <section>
            <h2 id="mail-title">
              {reset
                ? t("Passwort zurücksetzen", "Reset password")
                : t("E-Mail bestätigen", "Verify email")}
            </h2>
            {sent ? (
              <p role="status">
                {t(
                  "Wenn die Adresse berechtigt ist, kommt der Link per E-Mail. Er gilt 30 Minuten.",
                  "If the address is eligible, a link will arrive by email. It expires in 30 minutes.",
                )}
              </p>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (busy) return;
                  const form = e.currentTarget,
                    data = Object.fromEntries(new FormData(form));
                  wait(true);
                  try {
                    if (!token) {
                      await api("identity/request/", {
                        ...data,
                        purpose: mode,
                        language: en ? "en" : "de",
                      });
                      done(true);
                    } else {
                      await api("identity/complete/", {
                        ...data,
                        purpose: mode,
                        token,
                        consent: !!data.consent,
                        language: en ? "en" : "de",
                        policy_version: reset ? undefined : policy?.version,
                      });
                      back();
                      if (!reset) await onVerified();
                      else
                        notify(
                          t(
                            "Passwort geändert. Bitte anmelden.",
                            "Password updated. Please sign in.",
                          ),
                        );
                    }
                  } catch {
                    const error = form.querySelector("[role=alert]")!;
                    error.textContent = t(
                      "Link oder Angaben ungültig. Bitte prüfen oder einen neuen Link anfordern.",
                      "Check your details and password, or request a new link.",
                    );
                  } finally {
                    wait(false);
                  }
                }}
              >
                {!token ? (
                  <label>
                    E-Mail
                    <input
                      type="email"
                      autoComplete="email"
                      name="email"
                      required
                    />
                  </label>
                ) : (
                  <>
                    <label>
                      {t("Neues Passwort", "New password")}
                      <input
                        type="password"
                        autoComplete="new-password"
                        name="password"
                        required
                        minLength={8}
                        maxLength={128}
                      />
                    </label>
                    {!reset && (
                      <>
                        <label>
                          {t("Rolle", "Role")}
                          <select name="role" required defaultValue="">
                            <option disabled value="">
                              —
                            </option>
                            <option value="candidate">
                              {t("Ich suche Arbeit", "I want a job")}
                            </option>
                            <option value="employer">
                              {t("Ich suche Personal", "I’m hiring")}
                            </option>
                          </select>
                        </label>
                        <label>
                          {t("Alter", "Age")}
                          <select name="age" required defaultValue="">
                            <option disabled value="">
                              16+
                            </option>
                            <option value="16-17">16–17</option>
                            <option value="adult">18+</option>
                          </select>
                        </label>
                        <label>
                          <input type="checkbox" name="consent" required />
                          {policy ? t(
                            "Ich akzeptiere die Nutzungsbedingungen und habe die Datenschutzerklärung gelesen.",
                            "I accept the terms of use and have read the privacy policy.",
                          ) : t(
                            "Ich stimme der Speicherung meiner Testdaten zu.",
                            "I agree to storage of my test data.",
                          )}
                        </label>
                        {policy && (
                          <div className="row">
                            <a href={policy.terms_url} target="_blank" rel="noreferrer">
                              {t("Nutzungsbedingungen", "Terms of use")}
                            </a>
                            <a href={policy.privacy_url} target="_blank" rel="noreferrer">
                              {t("Datenschutzerklärung", "Privacy policy")}
                            </a>
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
                <p role="alert" />
                <button className="primary" disabled={busy}>
                  {token
                    ? t("Bestätigen", "Confirm")
                    : t("Link anfordern", "Request link")}
                </button>
              </form>
            )}
            <button onClick={back} disabled={busy}>
              {t("Zur Anmeldung", "Back to sign in")}
            </button>
          </section>
        </dialog>
      )}
    </>
  );
}
