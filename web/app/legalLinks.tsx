"use client";

import { useEffect, useState } from "react";
import { api } from "./api";
import { LEGAL_VERSION } from "./legalContent";
import type { EnrollmentPolicy } from "./mailbox";

export function LegalLinks({ en = false }: { en?: boolean }) {
  const anchor = en ? "#english" : "";
  return (
    <div className="row" role="group" aria-label={en ? "Legal information" : "Rechtliche Informationen"}>
      <a href={`/terms${anchor}`}>{en ? "Terms of Service" : "Nutzungsbedingungen"}</a>
      <a href={`/privacy${anchor}`}>{en ? "Privacy Policy" : "Datenschutz"}</a>
      <a href={`/impressum${anchor}`}>{en ? "Legal notice" : "Impressum"}</a>
    </div>
  );
}

let verification: Promise<{ approved_legal_version?: string }> | undefined;
export function LegalNotice({ en }: { en: boolean }) {
  const [approved, markApproved] = useState<boolean | null>(null);
  useEffect(() => {
    verification ??= api<{ approved_legal_version?: string }>("identity/options/").finally(() => { verification = undefined; });
    void verification
      .then(({ approved_legal_version }) => markApproved(approved_legal_version === LEGAL_VERSION))
      .catch(() => {});
  }, []);
  return (
    <p>
      {"Version " + LEGAL_VERSION}
      {approved === false && (en ? " · Draft for approval" : " · Entwurf zur Freigabe")}
    </p>
  );
}

export function PolicyUpdate({ en, acceptedVersion, refresh }: {
  en: boolean;
  acceptedVersion?: string;
  refresh: () => Promise<void>;
}) {
  const [policy, setPolicy] = useState<EnrollmentPolicy>();
  const [saving, busy] = useState(false);
  const [error, tell] = useState(false);
  useEffect(() => {
    void api<{ policy?: EnrollmentPolicy }>("identity/options/")
      .then(({ policy }) => setPolicy(policy))
      .catch(() => {});
  }, []);
  if (!policy || policy.version === acceptedVersion) return null;
  return (
    <form className="stack" onSubmit={async (event) => {
      event.preventDefault();
      if (saving) return;
      const acknowledged = new FormData(event.currentTarget).has("legal-acceptance");
      busy(true);
      tell(false);
      try {
        await api("identity/policy/", {
          policy_version: policy.version, language: en ? "en" : "de", consent: acknowledged,
        });
        await refresh();
      } catch {
        tell(true);
      } finally {
        busy(false);
      }
    }}>
      <label>
        <input type="checkbox" name="legal-acceptance" required />
        {en ? "I accept the terms and have read the privacy policy." :
          "Ich akzeptiere die Nutzungsbedingungen und habe die Datenschutzerklärung gelesen."}
      </label>
      <button disabled={saving}>{en ? "Confirm version" : "Version bestätigen"} {policy.version}</button>
      {error && <p role="alert">{en ? "Unable to save. Reload to review the current version." :
        "Speichern fehlgeschlagen. Lade die Seite neu, um die aktuelle Version zu prüfen."}</p>}
    </form>
  );
}
