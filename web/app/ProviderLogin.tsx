import { PasswordField } from "./PasswordField";
import { useEffect, useState } from "react";
import { api } from "./api";

type Provider = "apple" | "google";
type Providers = { providers: Provider[]; linked: Provider[] };
const labels = { apple: "Apple", google: "Google" };
const storage = "videojob.oauth.verifier";
const root = "identity/providers/";

export async function redeemProviderReturn() {
  const match = /^#federation=([A-Za-z0-9_-]+)$/.exec(location.hash);
  if (!match) return false;
  history.replaceState(history.state, "", location.pathname + location.search);
  const verifier = sessionStorage.getItem(storage);
  sessionStorage.removeItem(storage);
  if (match[1] === "cancelled") return false;
  if (!verifier || match[1] === "failed") throw Error();
  await api(root + "finish/", { code: match[1], verifier });
  return true;
}

export function ProviderLogin({ en, settings = false }: { en: boolean; settings?: boolean }) {
  const t = (de: string, english: string) => en ? english : de;
  const [data, set] = useState<Providers>();
  const [password, secret] = useState("");
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);

  useEffect(() => {
    let active = true;
    void api<Providers>(root).then((value) => { if (active) set(value); }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function change(provider: Provider, unlink = false) {
    wait(true);
    fail(false);
    try {
      if (unlink) {
        await api(root + "unlink/", { provider, password });
        set(await api<Providers>(root));
        return;
      }
      const verifier = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
      const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
      const binding = Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
      const { url } = await api<{ url: string }>(root, { provider, binding, ...(settings ? { password } : {}) });
      sessionStorage.setItem(storage, verifier);
      location.assign(url);
    } catch {
      fail(true);
    } finally {
      secret("");
      wait(false);
    }
  }
  if (!data || (!data.providers.length && !(settings && data.linked.length))) return null;
  const actions = (settings ? [...new Set([...data.providers, ...data.linked])] : data.providers).map((provider) => {
    const linked = settings && data.linked.includes(provider);
    const label = linked ? t("Verbindung trennen", "Disconnect") : settings
      ? t("Konto verbinden", "Link account") : t("Anmelden mit", "Sign in with");
    return <button key={provider} disabled={busy || (settings && !password)} onClick={() => void change(provider, linked)}>
      {label} {labels[provider]}
    </button>;
  });
  const feedback = error && <p role="status">{t("Anmeldung fehlgeschlagen. Prüfe deine Kontoverbindung.", "Sign-in failed. Check your account link.")}</p>;
  if (!settings) return <div className="row">{actions}{feedback}</div>;
  return <details>
    <summary>{t("Apple- und Google-Anmeldung", "Apple and Google sign-in")}</summary>
    <PasswordField en={en} label={t("Aktuelles Passwort", "Current password")}  autoComplete="current-password" maxLength={128}
        value={password} onChange={(event) => secret(event.target.value)} />
    <div className="row">{actions}</div>
    {feedback}
  </details>;
}
