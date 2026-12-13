import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  StyleSheet,
  PanResponder,
  Alert,
  AppState,
  Share,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  useColorScheme,
  useWindowDimensions,
  ActivityIndicator,
} from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import * as SecureStore from "expo-secure-store";
import { SafeAreaView, SafeAreaProvider } from "react-native-safe-area-context";
import { swipe } from "./gestures";
import {
  client,
  instantApplication,
  clipQueue,
  appendJobs,
  normalizeRoot,
  RequestFailure,
  Job,
  Profile,
  Asset,
  Application,
  Message,
  safeDocuments,
  selected,
  submission,
  feedPath,
  tags,
  meetingProposal,
  Role,
} from "./core";
const root = normalizeRoot(
  process.env.EXPO_PUBLIC_API_URL || "https://videojob.smarbiz.sbs/api/",
  __DEV__,
);
const sandbox =
  root === "https://videojob.smarbiz.sbs/api/" ||
  process.env.EXPO_PUBLIC_SANDBOX === "1";
function Clip({ id, token, active }: { id: string; token: string; active: boolean }) {
  const player = useVideoPlayer(
    {
      uri: root + "assets/" + id + "/index.m3u8",
      headers: { Authorization: "Bearer " + token },
      contentType: "hls",
    },
    (p) => {
      p.loop = true;
      p.staysActiveInBackground = false;
    },
  );
  useEffect(() => {
    if (!active) { player.pause(); return; }
    if (AppState.currentState === "active") player.play();
    let resume = AppState.currentState !== "active";
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        resume ||= player.playing;
        player.pause();
      } else if (resume) {
        resume = false;
        player.play();
      }
    });
    return () => {
      sub.remove();
    };
  }, [active, player]);
  if (!active) return null;
  return (
    <VideoView
      style={StyleSheet.absoluteFill}
      player={player}
      contentFit="cover"
      nativeControls
    />
  );
}
function VideoPreview({ id, token }: { id: string; token: string }) {
  const player = useVideoPlayer({
    uri: root + "assets/" + id + "/index.m3u8",
    headers: { Authorization: "Bearer " + token },
    contentType: "hls",
  });
  return <VideoView style={StyleSheet.absoluteFill} player={player} contentFit="contain" nativeControls />;
}
function Button({ label, action }: { label: string; action: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={action}
      style={({ pressed }) => [styles.button, pressed && { opacity: 0.68 }]}
    >
      <Text style={{ fontWeight: "700", fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}
type Screen = "details" | "feed" | "search" | "apply" | "profile" | "inbox" | "thread";
const initialFilters: Record<string, string> = {
  mode: "for-you",
  q: "",
  city: "",
  lat: "",
  lon: "",
  radius: "30",
  salary: "",
  currency: "EUR",
  period: "month",
  remote: "",
  industry: "",
  benefit: "",
};
export default function App() {
  return (
    <SafeAreaProvider>
      <Workspace />
    </SafeAreaProvider>
  );
}
function Workspace() {
  const [token, auth] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [items, set] = useState<Job[]>([]),
    [index, move] = useState(0),
    [preview, selectVideo] = useState(0),
    [busy, wait] = useState(false),
    [en, lang] = useState(false),
    [dark, theme] = useState(useColorScheme() !== "light"),
    [profile, identify] = useState<Profile>(),
    [page, go] = useState<Screen>("feed"),
    [filters, filter] = useState(initialFilters),
    [draft, edit] = useState(initialFilters),
    [more, canLoad] = useState(false),
    [assets, files] = useState<Asset[]>([]),
    [documents, choose] = useState<string[]>([]),
    [answers, answer] = useState<string[]>([]),
    [message, write] = useState(""),
    [apps, inbox] = useState<Application[]>([]),
    [thread, open] = useState<Application>(),
    [messages, read] = useState<Message[]>([]),
    [when, date] = useState(""),
    [minutes, duration] = useState("30"),
    [meeting, type] = useState("video"),
    [instant, enableInstant] = useState(false),
    [skills, train] = useState(""),
    [city, locate] = useState(""),
    [profession, work] = useState(""),
    [visibility, show] = useState("private");
  const lock = useRef(false),
    { width, height } = useWindowDimensions(),
    job = items[index],
    candidate = profile?.role === "candidate",
    t = (de: string, eng: string) => (en ? eng : de);
  function clear() {
    auth("");
    identify(undefined);
    set([]);
    inbox([]);
    open(undefined);
    read([]);
    files([]);
    choose([]);
    answer([]);
    write("");
    edit(initialFilters);
    filter(initialFilters);
    move(0);
    go("feed");
    setEmail("");
    setPassword("");
    work("");
    locate("");
    train("");
    enableInstant(false);
    show("private");
    date("");
  }
  function expired() {
    clear();
    void SecureStore.deleteItemAsync("session").catch(() =>
      Alert.alert(t("Gerätespeicher prüfen", "Check device storage")),
    );
  }
  const api = client(root, token, expired);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      await fn();
    } catch (err) {
      const code = err instanceof RequestFailure ? err.status : 0;
      Alert.alert(
        code === 409
          ? t("Konflikt. Bitte aktualisieren.", "Conflict. Please refresh.")
          : code === 403
            ? t("Zugriff verweigert", "Access denied")
            : code === 400
              ? t("Eingaben prüfen", "Check your entries")
              : t("Anfrage fehlgeschlagen", "Request failed"),
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  async function start(key: string) {
    if (!key) throw Error();
    const request = client(root, key, expired);
    const p = await request<Profile>("me/");
    const jobs = await request<Job[]>("jobs/");
    await SecureStore.setItemAsync("session", key);
    clear();
    auth(key);
    identify(p);
    set(jobs);
    canLoad(jobs.length === 25 && p.role === "candidate");
  }
  useEffect(() => {
    void run(async () => {
      const key = await SecureStore.getItemAsync("session");
      if (key) await start(key);
    });
  }, []);
  function demo(role: Role) {
    return run(async () => {
      const d = await api<{ token: string }>("demo/", { role, device: true });
      clear();
      await start(d.token);
    });
  }
  async function load(f = filters, append = false) {
    const path = feedPath(f, append ? items.length : 0);
    if (!path)
      return Alert.alert(
        t("Koordinaten und Radius prüfen", "Check coordinates and radius"),
      );
    const rows = await api<Job[]>(path);
    const result = appendJobs(items, rows, index);
    set(append ? result.items : rows);
    move(append ? result.index : 0);
    canLoad(candidate && (append ? result.more : rows.length === 25));
    filter(f);
    go("feed");
  }
  function remove() {
    set(items.filter((x) => x.id !== job.id));
    move(Math.max(0, Math.min(index, items.length - 2)));
    go("feed");
  }
  function act(action: string) {
    if (!job || lock.current || action === "stay") return;
    if (action === "next" || action === "previous") {
      if (action === "next" && index === items.length - 1 && more)
        return run(() => load(filters, true));
      return move(
        Math.max(
          0,
          Math.min(items.length - 1, index + (action === "next" ? 1 : -1)),
        ),
      );
    }
    if (!candidate) return;
    return run(async () => {
      if (action === "apply") {
        if (!profile?.profession || !profile.city || !profile.adult)
          return Alert.alert(
            t(
              "Nur für Erwachsene mit Beruf und Ort im Profil",
              "Adults only. Add profession and city to your profile.",
            ),
          );
        const quick = instantApplication(profile, job);
        if (quick && page === "feed") {
          await api("jobs/" + job.id + "/apply/", quick);
          remove();
          Alert.alert(t("Gesendet", "Sent"));
          return;
        }
        files(safeDocuments(await api<Asset[]>("assets/")));
        choose([]);
        answer(job.questions.map(() => ""));
        write("");
        go("apply");
        return;
      }
      if (action === "follow") {
        const p = await api<Profile>("companies/" + job.company + "/follow/", {
          enabled: !profile?.following.includes(job.company),
        });
        if (profile) identify({ ...profile, following: p.following });
        if (filters.mode === "following") await load();
        return;
      }
      const enabled =
        action === "save" ? !job.saved : action === "like" ? !job.liked : true;
      await api("jobs/" + job.id + "/" + action + "/", { enabled });
      if (
        action === "skip" ||
        (filters.mode === "saved" && action === "save" && !enabled)
      )
        remove();
      else
        set(
          items.map((x) =>
            x.id !== job.id
              ? x
              : { ...x, [action === "like" ? "liked" : "saved"]: enabled },
          ),
        );
    });
  }
  function confirm(label: string, detail: string, fn: () => Promise<void>) {
    Alert.alert(label, detail, [
      { text: t("Abbrechen", "Cancel"), style: "cancel" },
      { text: label, onPress: () => run(fn) },
    ]);
  }
  function send(anon: boolean) {
    const payload = submission(
      anon,
      job.questions,
      answers,
      message,
      documents,
      assets,
    );
    if (!payload)
      return Alert.alert(
        t("Bitte alle Fragen beantworten", "Please complete all answers"),
      );
    confirm(
      anon
        ? t("Anonym bewerben", "Apply anonymously")
        : t("Bewerbung senden", "Send application"),
      job.organization.name +
        " · " +
        job.title +
        "\n" +
        (anon
          ? t(
              "Ohne Identität, Text oder Dateien",
              "Without identity, text or files",
            )
          : t(
              "Profil, Lebenslaufdaten, E-Mail, Antworten, Nachricht und ausgewählte Dateien teilen?",
              "Share profile, CV data, email, answers, message and selected files?",
            )),
      async () => {
        await api("jobs/" + job.id + "/apply/", payload);
        remove();
        write("");
        choose([]);
        answer([]);
        Alert.alert(t("Gesendet", "Sent"));
      },
    );
  }
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.max(Math.abs(g.dx), Math.abs(g.dy)) > 15,
    onPanResponderRelease: (_, g) => act(swipe(g.dx, g.dy, width, height)),
  });
  const color = dark ? "white" : "#161629";
  const txt = (label: string, bold = false) => (
    <Text
      style={{
        color,
        fontSize: bold ? 22 : 16,
        fontWeight: bold ? "800" : "400",
      }}
    >
      {label}
    </Text>
  );
  const button = (label: string, action: () => void) => (
    <Button label={label} action={action} />
  );
  const field = (
    label: string,
    value: string,
    setter: (s: string) => void,
    maxLength = 120,
  ) => (
    <View style={{ gap: 4 }}>
      {txt(label)}
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={setter}
        style={styles.input}
        maxLength={maxLength}
        multiline={maxLength > 160}
      />
    </View>
  );
  const row = (...children: React.ReactNode[]) => (
    <View style={styles.row}>{React.Children.toArray(children)}</View>
  );
  const stamp = (date: string) =>
    new Date(date).toLocaleString(en ? "en-GB" : "de-DE");
  const statuses: Record<string, string[]> = {
    submitted: ["Eingereicht", "Submitted"],
    viewed: ["Gesehen", "Viewed"],
    review: ["In Prüfung", "Under review"],
    shortlist: ["Engere Auswahl", "Shortlist"],
    match: ["Match", "Match"],
    interview_requested: ["Gespräch angefragt", "Interview requested"],
    interview_scheduled: ["Termin bestätigt", "Interview booked"],
    interview_completed: ["Gespräch beendet", "Interview complete"],
    trial: ["Probearbeit", "Trial"],
    offer: ["Angebot", "Offer"],
    negotiation: ["Verhandlung", "Negotiation"],
    contract_received: ["Vertrag erhalten", "Contract received"],
    signed: ["Unterschrieben", "Signed"],
    hired: ["Eingestellt", "Hired"],
    rejected: ["Abgelehnt", "Rejected"],
    withdrawn: ["Zurückgezogen", "Withdrawn"],
    closed: ["Beendet", "Closed"],
  };
  const status = (s: string) => statuses[s]?.[en ? 1 : 0] || s;
  async function list(older = false) {
    const rows = await api<Application[]>(
      "applications/?limit=25" +
        (older ? "&before=" + apps[apps.length - 1].id : ""),
    );
    inbox(older ? [...apps, ...rows] : rows);
    open(undefined);
    read([]);
    go("inbox");
  }
  async function view(a: Application) {
    read(await api<Message[]>("applications/" + a.id + "/messages/"));
    open(a);
    write("");
    date("");
    go("thread");
  }
  async function post(data: object) {
    if (!thread) return;
    await api("applications/" + thread.id + "/messages/", data);
    write("");
    date("");
    await view(thread);
  }
  function transition(s: string) {
    if (!thread) return;
    confirm(
      s === "reveal"
        ? t("Profil und E-Mail freigeben", "Reveal profile and email")
        : status(s),
      thread.company + " · " + thread.job,
      async () => {
        await api("applications/" + thread.id + "/" + s + "/", {
          consent: true,
        });
        await list();
      },
    );
  }
  const active =
    thread &&
    !["closed", "withdrawn", "rejected", "hired"].includes(thread.status);
  const formats: Record<string, string> = {
    video: "Video",
    phone: t("Telefon", "Phone"),
    onsite: t("Vor Ort", "On site"),
  };
  function screen() {
    if (!profile) return null;
    switch (page) {
      case "details":
        return (
          <>
            {txt(job.title, true)}
            {txt([job.organization.name, job.city, job.country, job.industry].filter(Boolean).join(" · "))}
            {txt(job.description)}
            {job.expires && txt(t("Frist ", "Deadline ") + stamp(job.expires))}
            {job.benefits.length > 0 && txt(job.benefits.join(" · "))}
            {job.organization.description && txt(job.organization.description)}
            {job.videos[preview] && (
              <View style={{ height: height * .48 }}>
                <VideoPreview key={job.videos[preview]} id={job.videos[preview]} token={token} />
              </View>
            )}
            {job.videos.length > 1 && row(...job.videos.map((id,i) =>
              button((i === preview ? "✓ " : "") + "Video " + (i+1), () => selectVideo(i))
            ))}
            {candidate && button(t("Bewerbung prüfen", "Review application"), () => act("apply"))}
            {candidate && button(t("Teilen", "Share"), () => run(async () => {
              await Share.share({ message: job.title + " " + root.replace(/api\/$/, "") + "#job=" + job.id });
            }))}
          </>
        );
      case "apply":
        return (
          <>
            {txt(job.title, true)}
            {txt(job.organization.name + " · " + job.city)}
            {txt(job.description)}
            {job.questions.map((q, i) => (
              <View key={i}>
                {field(
                  q,
                  answers[i],
                  (v) => answer(answers.map((a, j) => (i === j ? v : a))),
                  500,
                )}
              </View>
            ))}
            {field(
              t("Nachricht (optional)", "Message (optional)"),
              message,
              write,
              1500,
            )}
            {assets.map((a) => (
              <View key={a.id}>
                {button(
                  (documents.includes(a.id) ? "✓ " : "") +
                    (a.kind === "cv"
                      ? t("Lebenslauf", "CV")
                      : t("Zeugnis", "Certificate")) +
                    " · " +
                    a.id.slice(0, 8),
                  () => choose(selected(documents, a.id)),
                )}
              </View>
            ))}
            {button(
              t("Profil teilen und bewerben", "Share profile and apply"),
              () => send(false),
            )}
            {!job.questions.length &&
              button(
                t(
                  "Anonym ohne Text und Dateien",
                  "Anonymous without text and files",
                ),
                () => send(true),
              )}
          </>
        );
      case "profile":
        return (
          <>
            {txt(profile.email, true)}
            {field(t("Beruf", "Profession"), profession, work)}
            {field(t("Ort", "City"), city, locate)}
            {field(
              t("Kenntnisse, kommagetrennt", "Skills, comma separated"),
              skills,
              train,
              2400,
            )}
            {txt(t("Sichtbarkeit", "Visibility"))}
            {row(
              ...(profile.adult
                ? ["private", "anonymous", "visible"]
                : ["private"]
              ).map((v, i) =>
                button(
                  (visibility === v ? "✓ " : "") +
                    [
                      t("Privat", "Private"),
                      t("Anonym", "Anonymous"),
                      t("Sichtbar", "Visible"),
                    ][i],
                  () => show(v),
                ),
              ),
            )}
            {profile.adult && visibility === "visible" && (
              <>
                {txt(t(
                  "Direktbewerbung teilt Profil, E-Mail und Lebenslauf beim Wischen nach rechts oder Tippen ohne Rückfrage. Für Anhänge zuerst Details öffnen.",
                  "Instant apply shares profile, email and CV on right swipe or tap without confirmation. Open details first for attachments.",
                ))}
                {button((instant ? "✓ " : "") + t("Direktbewerbung", "Instant apply"), () => enableInstant(!instant))}
              </>
            )}
            {button(t("Speichern", "Save"), () =>
              run(async () => {
                const p = await api<Profile>(
                  "me/",
                  {
                    profession,
                    city,
                    visibility,
                    preferences: { skills: tags(skills), instant: visibility === "visible" && instant },
                  },
                  "PATCH",
                );
                identify(p);
                await load();
              }),
            )}
          </>
        );
      case "search":
        return (
          <>
            {row(
              ...["for-you", "trending", "following", "nearby", "saved"].map(
                (mode, i) =>
                  button(
                    (draft.mode === mode ? "✓ " : "") +
                      [
                        t("Für dich", "For you"),
                        "Trending",
                        t("Gefolgt", "Following"),
                        t("Nähe", "Nearby"),
                        t("Gemerkt", "Saved"),
                      ][i],
                    () => edit({ ...draft, mode }),
                  ),
              ),
            )}
            {Object.entries({
              q: t("Jobtitel", "Job title"),
              city: t("Ort", "City"),
              industry: t("Branche", "Industry"),
              salary: t("Mindestgehalt", "Minimum salary"),
              benefit: t("Vorteil", "Benefit"),
              ...(draft.mode === "nearby"
                ? {
                    lat: t("Breitengrad", "Latitude"),
                    lon: t("Längengrad", "Longitude"),
                    radius: "km",
                  }
                : {}),
            }).map(([k, label]) => (
              <View key={k}>
                {field(label, draft[k], (v) => edit({ ...draft, [k]: v }))}
              </View>
            ))}
            {draft.salary.trim() !== "" && (
              <>
                {row(...["EUR", "CHF"].map((currency) => button(
                  (draft.currency === currency ? "✓ " : "") + currency, () => edit({...draft, currency})
                )))}
                {row(...["hour","month","year"].map((period, i) => button(
                  (draft.period === period ? "✓ " : "") + [t("Stunde", "Hour"), t("Monat", "Month"), t("Jahr", "Year")][i], () => edit({...draft, period})
                )))}
              </>
            )}
            {row(
              button((draft.remote ? "✓ " : "") + "Remote", () =>
                edit({ ...draft, remote: draft.remote ? "" : "true" }),
              ),
              button(t("Zurücksetzen", "Reset"), () => edit(initialFilters)),
              button(t("Suchen", "Search"), () => run(() => load(draft))),
            )}
          </>
        );
      case "inbox":
        return (
          <>
            {button(t("Aktualisieren", "Refresh"), () => run(() => list()))}
            {!apps.length && txt(t("Keine Bewerbungen", "No applications"))}
            {apps.map((a) => (
              <View key={a.id}>
                {button(
                  "#" +
                    a.id +
                    " · " +
                    a.job +
                    " · " +
                    a.company +
                    "\n" +
                    status(a.status),
                  () => run(() => view(a)),
                )}
              </View>
            ))}
            {apps.length >= 25 &&
              apps.length % 25 === 0 &&
              button(t("Ältere laden", "Load older"), () =>
                run(() => list(true)),
              )}
          </>
        );
      case "thread":
        return (
          thread && (
            <>
              {txt(thread.job + " · " + thread.company, true)}
              {thread.history.map((e, i) => (
                <View key={i}>
                  {txt(stamp(e.at) + " · " + status(e.status))}
                </View>
              ))}
              {thread.anonymous
                ? txt(t("Anonyme Bewerbung", "Anonymous application"))
                : txt(
                    [
                      thread.profile.email,
                      thread.profile.profession,
                      thread.profile.city,
                      thread.message,
                      ...thread.answers,
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  )}
              {active &&
                candidate &&
                row(
                  thread.anonymous &&
                    button(t("Identität freigeben", "Reveal identity"), () =>
                      transition("reveal"),
                    ),
                  button(t("Zurückziehen", "Withdraw"), () =>
                    transition("withdrawn"),
                  ),
                )}
              {active &&
                !candidate &&
                !["signed", "contract_received"].includes(thread.status) &&
                row(
                  ...["viewed", "review", "shortlist", "match", "rejected"].map(
                    (s) => button(status(s), () => transition(s)),
                  ),
                )}
              {messages.map((m) => (
                <View
                  key={m.id}
                  style={{
                    padding: 14,
                    backgroundColor: "#8477db35",
                    gap: 8,
                    borderRadius: 18,
                  }}
                >
                  {txt(
                    (m.mine ? t("Ich", "Me") : t("Gegenüber", "Partner")) +
                      " · " +
                      stamp(m.created) +
                      (m.kind === "note" ? t(" · Intern", " · Internal") : ""),
                  )}
                  {txt(m.text)}
                  {m.starts && (
                    <>
                      {txt(
                        [
                          formats[m.meeting],
                          stamp(m.starts),
                          m.ends && stamp(m.ends),
                          m.cancelled
                            ? t("Abgesagt", "Cancelled")
                            : m.accepted
                              ? t("Bestätigt", "Confirmed")
                              : t("Offen", "Pending"),
                        ]
                          .filter(Boolean)
                          .join(" · "),
                      )}
                      {active &&
                        !m.cancelled &&
                        Date.parse(m.starts) > Date.now() &&
                        row(
                          !m.mine &&
                            !m.accepted &&
                            button(t("Bestätigen", "Accept"), () =>
                              run(() => post({ accept: m.id })),
                            ),
                          button(t("Absagen", "Cancel meeting"), () =>
                            confirm(
                              t("Absagen", "Cancel meeting"),
                              stamp(m.starts!),
                              () => post({ cancel: m.id }),
                            ),
                          ),
                        )}
                    </>
                  )}
                </View>
              ))}
              {button(t("Nachrichten aktualisieren", "Refresh messages"), () =>
                run(async () =>
                  read(
                    await api<Message[]>(
                      "applications/" + thread.id + "/messages/",
                    ),
                  ),
                ),
              )}
              {active && (!candidate || !thread.anonymous) && (
                <>
                  {field(
                    t(
                      "Nachricht oder Termindetails",
                      "Message or meeting details",
                    ),
                    message,
                    write,
                    2000,
                  )}
                  {row(
                    !thread.anonymous &&
                      button(t("Senden", "Send"), () =>
                        run(() => post({ kind: "chat", text: message })),
                      ),
                    !candidate &&
                      button(t("Interne Notiz", "Internal note"), () =>
                        run(() => post({ kind: "note", text: message })),
                      ),
                  )}
                  {!thread.anonymous &&
                    ![
                      "offer",
                      "negotiation",
                      "signed",
                      "contract_received",
                    ].includes(thread.status) && (
                      <>
                        {field(
                          t(
                            "Ortszeit JJJJ-MM-TT HH:mm",
                            "Local time YYYY-MM-DD HH:mm",
                          ),
                          when,
                          date,
                          16,
                        )}
                        {field(
                          t("Dauer (Minuten)", "Duration (minutes)"),
                          minutes,
                          duration,
                          3,
                        )}
                        {row(
                          ...Object.entries(formats).map(([v, label]) =>
                            button((meeting === v ? "✓ " : "") + label, () =>
                              type(v),
                            ),
                          ),
                        )}
                        {button(
                          t("Termin vorschlagen", "Propose interview"),
                          () => {
                            const data = meetingProposal(
                              message,
                              when,
                              minutes,
                              meeting,
                            );
                            if (!data)
                              return Alert.alert(
                                t(
                                  "Nachricht, Ortszeit und Dauer prüfen",
                                  "Check message, local time and duration",
                                ),
                              );
                            confirm(
                              t("Termin vorschlagen", "Propose interview"),
                              stamp(data.starts) +
                                " · " +
                                formats[meeting] +
                                " · " +
                                minutes +
                                " min\n" +
                                data.text,
                              () => post(data),
                            );
                          },
                        )}
                      </>
                    )}
                </>
              )}
            </>
          )
        );
    }
  }
  return (
    <SafeAreaView
      style={[styles.screen, !dark && { backgroundColor: "#f6f5ff" }]}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.top}>
          <Text style={[styles.logo, !dark && { color: "#554198" }]}>
            ▼ videojob
          </Text>
          {button(en ? "DE" : "EN", () => lang(!en))}
          {button(dark ? t("Hell", "Light") : t("Dunkel", "Dark"), () =>
            theme(!dark),
          )}
        </View>
        {busy && <ActivityIndicator color={dark ? "#ceff64" : "#554198"} />}
        {!profile ? (
          <ScrollView
            contentContainerStyle={styles.form}
            keyboardShouldPersistTaps="handled"
          >
            {sandbox ? (
              <>
                {txt(t("Testbereich", "Sandbox"), true)}
                {txt(
                  t("Nur fiktive Daten verwenden.", "Use fictional data only."),
                )}
                {button(t("Als Bewerber starten", "Start as candidate"), () =>
                  demo("candidate"),
                )}
                {button(t("Als Arbeitgeber starten", "Start as employer"), () =>
                  demo("employer"),
                )}
              </>
            ) : (
              <>
                {txt(t("Anmelden", "Sign in"), true)}
                <TextInput
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  placeholder="E-Mail"
                  placeholderTextColor="#444"
                  accessibilityLabel="E-Mail"
                  style={styles.input}
                  onChangeText={setEmail}
                />
                <TextInput
                  secureTextEntry
                  accessibilityLabel={t("Passwort", "Password")}
                  placeholder={t("Passwort", "Password")}
                  placeholderTextColor="#444"
                  style={styles.input}
                  onChangeText={setPassword}
                  value={password}
                />
                {button(t("Weiter", "Continue"), () =>
                  run(async () => {
                    const d = await api<{ token: string }>("auth/login/", {
                      email,
                      password,
                      device: true,
                    });
                    await start(d.token);
                  }),
                )}
              </>
            )}
          </ScrollView>
        ) : (
          <>
            <ScrollView
              horizontal
              style={{ flexGrow: 0 }}
              contentContainerStyle={{ gap: 8, padding: 8 }}
            >
              {button("Jobs", () => run(() => load()))}
              {candidate &&
                button(t("Suche", "Search"), () => {
                  edit(filters);
                  go("search");
                })}
              {candidate &&
                button(t("Profil", "Profile"), () => {
                  work(profile.profession);
                  locate(profile.city);
                  train(
                    Array.isArray(profile.preferences.skills)
                      ? profile.preferences.skills.join(", ")
                      : "",
                  );
                  show(profile.visibility);
                  enableInstant(profile.preferences.instant === true);
                  go("profile");
                })}
              {button(t("Bewerbungen", "Applications"), () =>
                run(() => list()),
              )}
              {sandbox &&
                button(
                  candidate
                    ? t("Arbeitgeber", "Employer")
                    : t("Bewerber", "Candidate"),
                  () => demo(candidate ? "employer" : "candidate"),
                )}
              {button(t("Abmelden", "Sign out"), () =>
                run(async () => {
                  try {
                    await api("me/", {});
                  } finally {
                    clear();
                    await SecureStore.deleteItemAsync("session");
                  }
                }),
              )}
            </ScrollView>
            {page === "feed" ? (
              <>
                {job ? (
                  <View style={styles.clip} {...pan.panHandlers}>
                    {clipQueue(items, index).map(({ job, id, active }) => (
                      <Clip key={job} id={id} token={token} active={active} />
                    ))}
                    <View style={styles.caption}>
                      <Text style={styles.label}>
                        {job.organization.name} · {job.city}
                        {job.salary
                          ? " · " +
                            job.salary +
                            " " +
                            job.currency +
                            " / " +
                            job.period
                          : ""}
                      </Text>
                      <Pressable accessibilityRole="button" onPress={() => { if (!lock.current) { selectVideo(0); go("details"); } }}>
                        <Text numberOfLines={2} style={styles.title}>{job.title} ›</Text>
                      </Pressable>
                      <Text numberOfLines={3} style={styles.label}>
                        {job.description}
                      </Text>
                      {candidate &&
                        row(
                          button(
                            job.saved
                              ? t("Entfernen", "Unsave")
                              : t("Merken", "Save"),
                            () => act("save"),
                          ),
                          button(instantApplication(profile, job) ? t("Direkt senden", "Apply instantly") : t("Bewerben", "Apply"), () => act("apply")),
                          button(
                            job.liked
                              ? t("Gefällt nicht mehr", "Unlike")
                              : t("Gefällt mir", "Like"),
                            () => act("like"),
                          ),
                          button(
                            profile.following.includes(job.company)
                              ? t("Entfolgen", "Unfollow")
                              : t("Folgen", "Follow"),
                            () => act("follow"),
                          ),
                        )}
                    </View>
                  </View>
                ) : (
                  txt(t("Keine weiteren Treffer", "No further results"))
                )}
                <View style={styles.top}>
                  {button(t("Zurück", "Back"), () => act("previous"))}
                  {candidate &&
                    job &&
                    button(t("Überspringen", "Skip"), () => act("skip"))}
                  {button(t("Weiter", "Next"), () =>
                    job ? act("next") : run(() => load()),
                  )}
                </View>
              </>
            ) : (
              <ScrollView
                key={page}
                contentContainerStyle={styles.form}
                keyboardShouldPersistTaps="handled"
              >
                {screen()}
                {button(t("Zurück", "Back"), () =>
                  page === "thread" ? run(() => list()) : go("feed"),
                )}
              </ScrollView>
            )}
          </>
        )}
      </KeyboardAvoidingView>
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
  logo: { fontSize: 20, fontWeight: "900", color: "#ceff64" },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  form: { flexGrow: 1, justifyContent: "center", gap: 18, padding: 24 },
  input: {
    backgroundColor: "white",
    padding: 16,
    borderRadius: 16,
    color: "#101117",
  },
  title: {
    color: "white",
    fontSize: 26,
    fontWeight: "800",
    letterSpacing: -0.5,
  },
  button: { backgroundColor: "#ceff64", padding: 12, borderRadius: 16 },
  clip: {
    flex: 1,
    backgroundColor: "#554198",
    justifyContent: "flex-end",
    borderRadius: 24,
    overflow: "hidden",
  },
  caption: { backgroundColor: "#11111cbd", gap: 10, padding: 12 },
  label: { fontSize: 16, color: "white" },
});
