import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  PanResponder,
  Alert,
  SafeAreaView,
  useWindowDimensions,
  ActivityIndicator,
} from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import * as SecureStore from "expo-secure-store";
import { swipe, applicationConsent } from "./gestures";
const root =
  process.env.EXPO_PUBLIC_API_URL || "https://videojob.smarbiz.sbs/api/";
type Job = {
  id: number;
  videos: string[];
  city: string;
  title: string;
  description: string;
  organization: { name: string };
  salary?: number;
  currency: string;
  questions: string[];
};
function Clip({ id, token }: { id: string; token: string }) {
  const player = useVideoPlayer(
    {
      uri: root + "assets/" + id + "/index.m3u8",
      headers: { Authorization: "Bearer " + token },
      contentType: "hls",
    },
    (p) => {
      p.loop = true;
      p.play();
    },
  );
  return (
    <VideoView
      style={StyleSheet.absoluteFill}
      player={player}
      contentFit="cover"
      nativeControls={false}
    />
  );
}
function Button({ label, action }: { label: string; action: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={styles.button}
    >
      <Text style={{ fontWeight: "700", fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}
export default function App() {
  const [token, auth] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [items, set] = useState<Job[]>([]),
    [index, move] = useState(0),
    [busy, wait] = useState(false),
    [en, lang] = useState(false);
  const { width, height } = useWindowDimensions(),
    job = items[index],
    t = (de: string, eng: string) => (en ? eng : de);
  async function run(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    try {
      await fn();
    } catch {
      Alert.alert(t("Anfrage fehlgeschlagen", "Request failed"));
    } finally {
      wait(false);
    }
  }
  async function api(path: string, data?: object, key = token) {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (key) headers.Authorization = "Bearer " + key;
    else
      headers["X-CSRFToken"] = (
        await (await fetch(root + "csrf/", { credentials: "include" })).json()
      ).csrf;
    const r = await fetch(root + path, {
      method: data ? "POST" : "GET",
      credentials: "include",
      headers,
      body: JSON.stringify(data),
    });
    if (!r.ok) throw Error();
    return r.status === 204 ? null : r.json();
  }
  async function start(key: string) {
    const list = await api("jobs/", undefined, key);
    await SecureStore.setItemAsync("session", key);
    auth(key);
    set(list);
    move(0);
    setPassword("");
  }
  useEffect(() => {
    SecureStore.getItemAsync("session").then((key) => {
      if (key) run(() => start(key));
    });
  }, []);
  const action = (v: string) => {
    if (!job || busy) return;
    if (v === "next" || v === "previous")
      return move(
        Math.max(
          0,
          Math.min(items.length - 1, index + (v === "next" ? 1 : -1)),
        ),
      );
    const submit = (anonymous = false) =>
      run(async () => {
        await api(
          "jobs/" + job.id + "/" + v + "/",
          v === "apply" ? applicationConsent(anonymous) : {},
        );
        if (["apply", "skip"].includes(v)) {
          set(items.filter((j) => j.id !== job.id));
          move(Math.max(0, Math.min(index, items.length - 2)));
        } else Alert.alert(t("Gespeichert", "Saved"));
      });
    if (v === "apply") {
      if (job.questions.length)
        return Alert.alert(
          t("Fragen im Web beantworten", "Answer questions on the web"),
        );
      Alert.alert(
        job.title,
        t(
          "Anonym bleiben oder E-Mail und Profil inklusive Lebenslauf teilen?",
          "Stay anonymous or share email and profile including CV?",
        ),
        [
          { text: t("Abbrechen", "Cancel"), style: "cancel" },
          { text: t("Anonym", "Anonymous"), onPress: () => submit(true) },
          {
            text: t("Profil teilen", "Share profile"),
            onPress: () => submit(false),
          },
        ],
      );
    } else submit();
  };
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.max(Math.abs(g.dx), Math.abs(g.dy)) > 15,
    onPanResponderRelease: (_, g) => {
      const a = swipe(g.dx, g.dy, width, height);
      if (a !== "stay") action(a);
    },
  });
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <Text style={styles.logo}>▼ videojob</Text>
        <Button label={en ? "DE" : "EN"} action={() => lang(!en)} />
      </View>
      {!token ? (
        <View style={styles.form}>
          <Text style={styles.title}>{t("Anmelden", "Sign in")}</Text>
          <TextInput
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            placeholder="E-Mail"
            accessibilityLabel="E-Mail"
            style={styles.input}
            onChangeText={setEmail}
          />
          <TextInput
            secureTextEntry
            accessibilityLabel="Password"
            placeholder={t("Passwort", "Password")}
            style={styles.input}
            onChangeText={setPassword}
            value={password}
          />
          <Button
            label={t("Weiter", "Continue")}
            action={() =>
              run(async () => {
                let d = await api("auth/login/", {
                  email,
                  password,
                  device: true,
                });
                if (d.role !== "candidate") throw Error();
                await start(d.token);
              })
            }
          />
        </View>
      ) : (
        <>
          {job ? (
            <View style={styles.clip} {...pan.panHandlers}>
              {job.videos[0] && (
                <Clip key={job.id} id={job.videos[0]} token={token} />
              )}
              <View style={styles.caption}>
                <Text style={styles.label}>
                  {job.organization.name} · {job.city}
                </Text>
                <Text style={styles.title}>{job.title}</Text>
                <Text numberOfLines={3} style={styles.label}>
                  {job.description}
                </Text>
                <View style={styles.top}>
                  <Button
                    label={t("Merken", "Save")}
                    action={() => action("save")}
                  />
                  <Button
                    label={t("Bewerben", "Apply")}
                    action={() => action("apply")}
                  />
                </View>
              </View>
            </View>
          ) : (
            <Text style={styles.label}>
              {t("Keine weiteren Treffer", "No further results")}
            </Text>
          )}
          <View style={styles.top}>
            <Button label={t("Weiter", "Next")} action={() => action("next")} />
            <Button
              label={t("Abmelden", "Sign out")}
              action={() =>
                run(async () => {
                  try {
                    await api("me/", {});
                  } finally {
                    await SecureStore.deleteItemAsync("session");
                    auth("");
                    set([]);
                  }
                })
              }
            />
          </View>
        </>
      )}
      {busy && <ActivityIndicator color="#ceff64" />}
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#101117" },
  top: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 14,
  },
  logo: { fontSize: 26, fontWeight: "900", color: "#ceff64" },
  form: { flex: 1, justifyContent: "center", gap: 18, padding: 24 },
  input: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 16,
    color: "#101117",
  },
  title: {
    color: "white",
    fontSize: 36,
    fontWeight: "800",
    letterSpacing: -1.6,
  },
  button: { backgroundColor: "#ceff64", padding: 15, borderRadius: 16 },
  clip: {
    flex: 1,
    backgroundColor: "#554198",
    justifyContent: "flex-end",
    borderRadius: 24,
    overflow: "hidden",
  },
  caption: { backgroundColor: "#11111cbd", gap: 10, padding: 20 },
  label: { fontSize: 16, color: "white" },
});
