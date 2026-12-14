import React, { useContext, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { CryptoDigestAlgorithm, digestStringAsync, randomUUID } from "expo-crypto";
import { openAuthSessionAsync } from "expo-web-browser";
import type { Api } from "./core";
import { Button, Field, Theme } from "./ui";

type Provider = "apple" | "google";
type Options = { providers: Provider[]; linked: Provider[] };
const labels = { apple: "Apple", google: "Google" };
const path = "identity/providers/";
const redirect = "videojob://oauth";

export function ProviderLogin({ api, en, signedIn, onLogin, run }: {
  api: Api;
  en: boolean;
  signedIn?: boolean;
  onLogin: (token: string) => Promise<void>;
  run: (fn: () => Promise<void>) => void;
}) {
  const colors = useContext(Theme);
  const t = (de: string, english: string) => en ? english : de;
  const [data, set] = useState<Options>();
  const [password, secret] = useState("");
  const [open, toggle] = useState(false);
  useEffect(() => {
    let active = true;
    void api<Options>(path).then((value) => { if (active) set(value); }).catch(() => {});
    return () => { active = false; };
  }, [signedIn]);
  if (!data || (!data.providers.length && !(signedIn && data.linked.length))) return null;

  async function change(provider: Provider, unlink: boolean) {
    try {
      if (unlink) {
        await api(path + "unlink/", { provider, password });
        set(await api<Options>(path));
        return;
      }
      const verifier = (randomUUID() + randomUUID()).replaceAll("-", "");
      const binding = await digestStringAsync(CryptoDigestAlgorithm.SHA256, verifier);
      const { url } = await api<{ url: string }>(path, { provider, device: true, binding, ...(signedIn ? { password } : {}) });
      const returned = await openAuthSessionAsync(url, redirect);
      if (returned.type !== "success") return;
      const match = /^videojob:\/\/oauth\?federation=([A-Za-z0-9_-]+)$/.exec(returned.url);
      if (match?.[1] === "cancelled") return;
      if (match?.[1]?.length !== 43) throw Error();
      const result = await api<{ token?: string; linked?: boolean }>(path + "finish/", { code: match[1], verifier });
      if (result.token) await onLogin(result.token);
      else set(await api<Options>(path));
    } finally {
      secret("");
    }
  }

  return <View style={{gap: 8}}>
    {signedIn && <Button label={t("Apple- und Google-Anmeldung", "Apple and Google sign-in")} action={() => toggle(!open)} />}
    {(!signedIn || open) && <>
      {signedIn && <Field label={t("Aktuelles Passwort", "Current password")} value={password}
        onChangeText={secret} secureTextEntry maxLength={128} />}
      {!signedIn && <Text style={{color: colors.muted}}>{t("Mit verbundenem Konto anmelden", "Sign in with a linked account")}</Text>}
      {(signedIn ? [...new Set([...data.providers, ...data.linked])] : data.providers).map((provider) => {
        const linked = !!signedIn && data.linked.includes(provider);
        const action = linked ? t("Verbindung trennen", "Disconnect") : signedIn
          ? t("Konto verbinden", "Link account") : t("Anmelden mit", "Sign in with");
        return <Button key={provider} label={action + " " + labels[provider]} disabled={!!signedIn && !password}
          action={() => run(() => change(provider, linked))} />;
      })}
    </>}
  </View>;
}
