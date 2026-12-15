import { ClipEditor } from "./ClipEditor";
import { ProviderLogin } from "./ProviderLogin";
import { PushReminders } from "./PushReminders";
import { AtsConsent } from "./AtsConnection";
import { Vacancies } from "./Vacancies";
import { StoryStudio } from "./StoryStudio";
import {MyShifts} from "./Community";
import {randomUUID} from "expo-crypto";
import {InterviewTime} from "./InterviewTime";
import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  Modal,
  StatusBar,
  Keyboard,
  Pressable,
  StyleSheet,
  PanResponder,
  Alert,
  AppState,
  Image,
  Linking,
  Share,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  useColorScheme,
  useWindowDimensions,
  ActivityIndicator,
} from "react-native";
import { useEvent } from "expo";
import Feather from "@expo/vector-icons/Feather";
import { Button, Input, Field, Tab, Theme, palette, lime } from "./ui";
import { useVideoPlayer, VideoView } from "expo-video";
import * as SecureStore from "expo-secure-store";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { SafeAreaView, SafeAreaProvider } from "react-native-safe-area-context";
import { swipe } from "./gestures";
import { Assistant } from "./Assistant";
import { Hiring } from "./Hiring";
import { clearAgreementCopies, shareAgreementCopy, shareCalendarCopy } from "./agreementFile";
import { Community, ShiftPanel } from "./Community";
import { Billing } from "./Billing";
import { SalaryComparison } from "./SalaryComparison";
import type { AlertFeed } from "./core";
import {
  client,
  freshThread,
  mergePage,
  calendar,
  Invitation,
  Card,
  Resume,
  Privacy,
  resumeAction,
  linkRequest,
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
  chooseAsset,
  Updates,
  submission,
  feedPath,
  tags,
  meetingProposal,
  workPreferences,
  workPreferencePatch,
  extraProfile,
  extraProfilePatch,
  ExtraProfileKey,
  CompanyOverview,
  Role,
} from "./core";
const configuredApi = process.env.EXPO_PUBLIC_API_URL;
const root = normalizeRoot(configuredApi || "https://videojob.smarbiz.sbs/api/", __DEV__);
const sandbox =
  !configuredApi || process.env.EXPO_PUBLIC_SANDBOX === "1";
type FeatherName = React.ComponentProps<typeof Feather>["name"];
function MediaAction({icon, label, action, selected}:{
  icon:FeatherName; label:string; action:()=>void; selected?:boolean;
}) {
  return <Pressable onPress={action} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{selected}}
    style={({pressed})=>[styles.mediaAction,{opacity:pressed?0.65:1}]}>
    <Feather name={icon} color={selected?lime:"#fff"} size={21}/>
  </Pressable>;
}

function Clip({
  menu,
  en,
  id,
  token,
  active,
  vacancy,
}: {
  id: string;
  token: string;
  active: boolean;
  vacancy?: number;
  menu: boolean;
  en: boolean;
}) {
  const player = useVideoPlayer(
    {
      uri: root + "assets/" + id + "/index.m3u8",
      headers: { Authorization: "Bearer " + token },
      contentType: "hls",
    },
    (p) => {
      p.loop = true;
      p.muted = true;
      p.staysActiveInBackground = false;
    },
  );
  useEffect(() => {
    if (!active) {
      player.pause();
      return;
    }
    let recorded = false;
    const played = player.addListener("playingChange", ({ isPlaying }) => {
      if (
        !vacancy ||
        recorded ||
        !isPlaying ||
        AppState.currentState !== "active"
      )
        return;
      recorded = true;
      void client(root, token)("jobs/" + vacancy + "/play/", {
        video: id,
      }).catch(() => {
        recorded = false;
      });
    });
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
      played.remove();
    };
  }, [active, player, vacancy, token, id]);
  useEffect(()=>{
    if(!active||menu||!vacancy)return;
    let seconds=0;
    const timer=setInterval(()=>{
      if(AppState.currentState!=="active"||!player.playing)return;
      seconds++;
      if(seconds===5||seconds===20)void client(root,token)("jobs/"+vacancy+"/watch/",{video:id,seconds}).catch(()=>{});
    },1000);
    return ()=>clearInterval(timer);
  },[active,menu,vacancy,player,token,id]);
  // A sheet should neither count a second impression nor resume a manual pause.
  const resumeOnClose = useRef(false);
  useEffect(() => {
    if (!active) {
      resumeOnClose.current = false;
    } else if (menu) {
      resumeOnClose.current = player.playing;
      player.pause();
    } else if (resumeOnClose.current && AppState.currentState === "active") {
      player.play();
      resumeOnClose.current = false;
    }
  }, [menu, active, player]);
  const ref = useRef<VideoView>(null);
  const {isPlaying} = useEvent(player, "playingChange", {isPlaying:player.playing});
  const {muted} = useEvent(player, "mutedChange", {muted:player.muted});
  const {status} = useEvent(player, "statusChange", {status:player.status});
  if (!active) return null;
  return <>
    <VideoView ref={ref} style={StyleSheet.absoluteFill} player={player}
      contentFit="cover" nativeControls={false} surfaceType="textureView"
      fullscreenOptions={{enable:true}} />
    <View style={styles.mediaBar}>
      {status==="loading" && <ActivityIndicator color={lime} />}
      {status==="error" ? <Text style={styles.label}>{en?"Video unavailable":"Video nicht verfügbar"}</Text> : <>
        <MediaAction icon={isPlaying?"pause":"play"} label={isPlaying?"Pause":en?"Play":"Abspielen"}
          action={()=>isPlaying?player.pause():player.play()} />
        <MediaAction icon={muted?"volume-x":"volume-2"}
          label={muted?(en?"Unmute":"Ton an"):(en?"Mute":"Ton aus")}
          action={()=>{player.muted=!player.muted;}} />
        <MediaAction icon="maximize" label={en?"Full screen":"Vollbild"}
          action={()=>void ref.current?.enterFullscreen().catch(()=>Alert.alert(en?"Full screen unavailable":"Vollbild nicht verfügbar"))} />
      </>}
    </View>
  </>;
}
function VideoPreview({ id, token }: { id: string; token: string }) {
  const player = useVideoPlayer({
    uri: root + "assets/" + id + "/index.m3u8",
    headers: { Authorization: "Bearer " + token },
    contentType: "hls",
  });
  return (
    <VideoView
      style={StyleSheet.absoluteFill}
      player={player}
      contentFit="contain"
      nativeControls
    />
  );
}
type SupportTicket = { id: number; subject: string; body: string; response: string; resolved: boolean };
type Screen =
  | "assistant"
  | "alerts"
  | "community"
  | "billing"
  | "support"
  | "erase"
  | "legal"
  | "documents"
  | "resumes"
  | "privacy"
  | "calendar"
  | "vacancies"
  | "candidates"
  | "details"
  | "feed"
  | "search"
  | "apply"
  | "profile"
  | "inbox"
  | "thread";
const initialFilters: Record<string, string> = {
  mode: "for-you",
  q: "",
  folder: "",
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
  employment: "",
  country: "",
};
export default function App() {
  return (
    <SafeAreaProvider>
      <Workspace />
    </SafeAreaProvider>
  );
}
function Workspace() {
  const [chatting,showChat]=useState(false),[chatText,compose]=useState(""),[inboxSearch,setSearch]=useState(""),[unreadOnly,onlyUnread]=useState(false),[visiblePassword,revealPassword]=useState(false)
  const chatKey=useRef(""),chatLog=useRef<ScrollView>(null),pinned=useRef(true),seenMessage=useRef(0)
  const [loadedFilter,setLoadedFilter]=useState("")
  const [end,setEnd]=useState(false)
  const latestPage = useRef<Message[]>([])
  function read(rows: Message[]) { latestPage.current = rows; setMessages(rows) }
  function syncPage(rows: Message[], reset: boolean) {
    const page = mergePage(reset ? [] : latestPage.current, rows)
    if (!page.overlap) setEnd(rows.length < 40)
    read(page.items)
  }
  const [token, auth] = useState(""),
    [email, setEmail] = useState(""),
    [password, setPassword] = useState(""),
    [items, set] = useState<Job[]>([]),
    [emailLinks, allowLinks] = useState(false),
    [resumes, setResumes] = useState<Resume[]>([]),
    [cvTitle, setTitle] = useState(""),
    [cvText, setText] = useState(""),
    [privacy, setPrivacy] = useState<Privacy>(),
    [folder, setFolder] = useState(""),
    [reason, setReason] = useState(""),
    [languages, setLanguages] = useState(""),
    [availability, setAvailability] = useState("active"),
    [workPrefs, setWorkPrefs] = useState(() => workPreferences({})),
    [extraPrefs, setExtraPrefs] = useState(() => extraProfile({})),
    [employment, setEmployment] = useState(""),
    [ownAssets, setOwnAssets] = useState<Asset[]>([]),
    [appealDraft, setAppealDraft] = useState<Record<string,string>>({}),
    [assetPreview, setAssetPreview] = useState(""),
    [companyOverview, setCompanyOverview] = useState<CompanyOverview>(),
    [employerName, setEmployerName] = useState(""),
    [employers, setEmployers] = useState<{id: number; name: string}[]>(),
    [companyClip, setCompanyClip] = useState(""),
    [reviewBody, setReviewBody] = useState(""),
    [reviewScore, setReviewScore] = useState("5"),
    [tickets, setTickets] = useState<SupportTicket[]>([]),
    [ticketSubject, setTicketSubject] = useState(""),
    [ticketBody, setTicketBody] = useState(""),
    [erasurePassword, setErasurePassword] = useState(""),
    [legalPolicy, setLegalPolicy] = useState<{version: string}>(),
    [invites, setInvites] = useState<Invitation[]>([]),
    [schedule, setSchedule] = useState<Awaited<ReturnType<typeof calendar>>>(),
    [cards, setCards] = useState<Card[]>([]),
    [deckJob, setDeckJob] = useState<Job>(),
    [offset, setOffset] = useState(0),
    [updates, setUpdates] = useState<Updates>(),
    [index, move] = useState(0),
    [preview, selectVideo] = useState(0),
    [busy, wait] = useState(false),
    [en, lang] = useState(false),
    [dark, theme] = useState(useColorScheme() !== "light"),
    [profile, identify] = useState<Profile>(),
    [page, go] = useState<Screen>("feed"),
    [filters, filter] = useState(initialFilters),
    [draft, edit] = useState(initialFilters),
    [menu, setMenu] = useState(false),
    [more, canLoad] = useState(false),
    [assets, files] = useState<Asset[]>([]),
    [storyboard, setStoryboard] = useState(""),
    [documents, choose] = useState<string[]>([]),
    [answers, answer] = useState<string[]>([]),
    [message, write] = useState(""),
    [apps, inbox] = useState<Application[]>([]),
    [thread, open] = useState<Application>(),
    [messages, setMessages] = useState<Message[]>([]),
    [when, date] = useState(""),
    [minutes, duration] = useState("30"),
    [meeting, type] = useState("video"),
    [instant, enableInstant] = useState(false),
    [skills, train] = useState(""),
    [city, locate] = useState(""),
    [profession, work] = useState(""),
    [visibility, show] = useState("private");
  const serial = useRef(0),
    lock = useRef(false),
    { width, height } = useWindowDimensions(),
    job = items[index],
    candidate = profile?.role === "candidate",
    t = (de: string, eng: string) => (en ? eng : de);
  useEffect(() => {
    if (page !== "erase") setErasurePassword("");
  }, [page]);
  function clear() {
    showChat(false);compose("");setSearch("");onlyUnread(false);revealPassword(false)
    clearAgreementCopies();
    setEmployerName("");
    setEmployers(undefined);
    setMenu(false);
    auth("");
    setInvites([]);
    setCards([]);
    setDeckJob(undefined);
    setStoryboard("");
    setOffset(0);
    setSchedule(undefined);
    setResumes([]);
    setTitle("");
    setText("");
    setReason("");
    setFolder("");
    setLanguages("");
    setAvailability("active");
    setExtraPrefs(extraProfile({})); setWorkPrefs(workPreferences({})); setEmployment("");
    editClip(undefined); setOwnAssets([]); setAppealDraft({}); setAssetPreview(""); setCompanyOverview(undefined); setCompanyClip(""); setReviewBody(""); setReviewScore("5");
    setTickets([]); setTicketSubject(""); setTicketBody("");
    setLegalPolicy(undefined);
    setPrivacy(undefined);
    setUpdates(undefined);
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
    serial.current++;
    lock.current = true;
    wait(true);
    try {
      await fn();
    } catch (err) {
      const code = err instanceof RequestFailure ? err.status : 0;
      Alert.alert(
        code >= 500
          ? t("VideoJob ist nicht erreichbar. Bitte erneut versuchen.", "Unable to reach VideoJob. Please try again.")
          : code === 409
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
    const jobs = await request<Job[]>("jobs/?sponsor_labels=1");
    await SecureStore.setItemAsync("session", key);
    clear();
    auth(key);
    identify(p);
    set(jobs);
    canLoad(jobs.length === 25 && p.role === "candidate");
  }
  useEffect(() => {
    clearAgreementCopies();
    void run(async () => {
      const locale = await SecureStore.getItemAsync("language").catch(()=>null);
      lang(locale === "en");
      const key = await SecureStore.getItemAsync("session");
      if (!sandbox) {
        const opts = await client(root)<{ email_links: boolean }>(
          "identity/options/",
        ).catch(() => null);
        allowLinks(opts?.email_links === true);
      }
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
    const rows = await api<Job[]>(path + "&sponsor_labels=1");
    const result = appendJobs(items, rows, index);
    set(append ? result.items : rows);
    move(append ? result.index : 0);
    canLoad(candidate && (append ? result.more : rows.length === 25));
    filter(f);
    go("feed");
  }
  function receiptAlert(receipt: {id:number; status:string}) {
    if(receipt.status!=="match")return Alert.alert(t("Gesendet","Sent"));
    Alert.alert(t("Es ist ein Match!", "It's a match!"),job.title,[
      {text:t("Später","Later"),style:"cancel"},
      {text:t("Chat öffnen","Open chat"),onPress:()=>run(async()=>{await view(receipt);showChat(true)})},
    ]);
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
          const current = await api<Profile>("me/");
          identify(current);
          if (!instantApplication(current, job)) {
            return Alert.alert(
              t(
                "Profil geändert. Bitte erneut prüfen.",
                "Profile changed. Review before applying.",
              ),
            );
          }
          const receipt=await api<{id:number;status:string}>("jobs/" + job.id + "/apply/", quick);
          remove();
          receiptAlert(receipt);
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
        (action === "skip" || action === "disinterest") ||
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
        const receipt=await api<{id:number;status:string}>("jobs/" + job.id + "/apply/", payload);
        remove();
        write("");
        choose([]);
        answer([]);
        receiptAlert(receipt);
      },
    );
  }
  const pan = PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) =>
      Math.max(Math.abs(g.dx), Math.abs(g.dy)) > 15,
    onPanResponderRelease: (_, g) => act(swipe(g.dx, g.dy, width, height)),
  });
  const colors = dark ? palette.dark : palette.light;
  const color = colors.ink;
  const card = {padding:16, gap:10, backgroundColor:colors.panel, borderRadius:18};
  const primary = (label:string,action:()=>void) =>
    <Button label={label} action={action} variant="primary" disabled={busy}/>;
  const option = (icon:FeatherName,label:string,action:()=>void, danger=false) =>
    <Button icon={icon} label={label} variant={danger?"danger":"menu"} disabled={busy}
      action={()=>{setMenu(false); action();}}/>;
  const txt = (label: string, bold = false) => (
    <Text
      style={{
        color,
        fontSize: bold ? 23 : 16,
        lineHeight: bold ? 29 : 23,
        letterSpacing: bold ? -0.5 : 0,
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
    <Field label={label} value={value} onChangeText={setter} maxLength={maxLength} multiline={maxLength > 160}/>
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
  async function list(older = false,search=inboxSearch,unread=unreadOnly) {
    const filterKey=JSON.stringify([search,unread])
    older=older&&filterKey===loadedFilter
    const rows = await api<Application[]>(
      "applications/?limit=25&sort=activity&search="+encodeURIComponent(search)+"&unread="+Number(unread) +
        (older ? "&before=" + apps[apps.length - 1].id+"&activity="+(apps[apps.length-1].preview?.id||0) : ""),
    );
    if (candidate && !older) setInvites(await api<Invitation[]>("requests/"));
    setLoadedFilter(filterKey);inbox(older ? [...apps, ...rows] : rows);
    open(undefined);
    read([]);
    showChat(false);go("inbox");
  }
  function forgetThread() {
    inbox([]);
    open(undefined);
    read([]);
    write("");
    date("");
    showChat(false);go("inbox");
  }
  async function view(a: Pick<Application, "id">, reset = true) {
    try {
      const current = await freshThread(api, a.id);
      syncPage(current.messages, reset || (!candidate && current.application.status === "withdrawn"));
      open(current.application);
      if (reset) {
        compose("");chatKey.current="";seenMessage.current=0;pinned.current=true
        write("");
        date("");
      }
      go("thread");
    } catch (err) {
      if (
        err instanceof RequestFailure &&
        [403, 404].includes(err.status) &&
        lock.current
      )
        forgetThread();
      throw err;
    }
  }
  useEffect(() => {
    if (!token || page !== "thread" || !thread) return;
    let disposed = false,
      pending = false;
    const poll = async () => {
      if (
        disposed ||
        pending ||
        lock.current ||
        AppState.currentState !== "active"
      )
        return;
      pending = true;
      const version = serial.current;
      const valid = () =>
        !disposed && version === serial.current && !lock.current;
      try {
        const request = client(root, token, () => {
          if (valid()) expired();
        });
        const current = await freshThread(request, thread.id);
        if (valid()) {
          open(current.application);
          syncPage(current.messages, !candidate && current.application.status === "withdrawn");
        }
      } catch (err) {
        if (
          valid() &&
          err instanceof RequestFailure &&
          [403, 404].includes(err.status)
        )
          forgetThread();
      } finally {
        pending = false;
      }
    };
    const timer = setInterval(poll, 6000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void poll();
    });
    return () => {
      disposed = true;
      clearInterval(timer);
      sub.remove();
    };
  }, [token, page, thread?.id]);
  useEffect(()=>{
    if(!chatting||!thread||!thread.unread||!pinned.current||AppState.currentState!=="active")return
    const latest=messages.filter(m=>m.kind!=="note").at(-1)
    if(!latest||latest.id<=seenMessage.current)return
    seenMessage.current=latest.id
    void api("applications/"+thread.id+"/messages/",{read:latest.id}).catch(()=>{seenMessage.current=0})
  },[chatting,messages,thread])
  async function deck(start: number, vacancy = job) {
    const rows = await api<Card[]>(
      "jobs/" + vacancy.id + "/candidates/?offset=" + start,
    );
    setDeckJob(vacancy);
    setCards(rows);
    setOffset(start);
    go("candidates");
  }
  async function bookings(enabled?: boolean) {
    setSchedule(await calendar(api, enabled));
    go("calendar");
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
        if(s==="reveal"&&chatting)await view(thread,false);else await list();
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
  function requestLink(purpose: "verify" | "reset") {
    const data = linkRequest(email, purpose, en);
    if (!data || !emailLinks || sandbox)
      return Alert.alert(t("E-Mail prüfen", "Check email"));
    return run(async () => {
      await api("identity/request/", data);
      setPassword("");
      Alert.alert(
        t(
          "Für zugelassene Adressen kommt ein Link. Im Browser abschließen und hier anmelden.",
          "Eligible addresses receive a link. Finish in your browser and sign in here.",
        ),
      );
    });
  }
  const legalLinks = () => row(
    ...[
      ["terms", t("Nutzungsbedingungen", "Terms of Service")],
      ["privacy", t("Datenschutz", "Privacy Policy")],
      ["impressum", t("Impressum", "Legal notice")],
    ].map(([path, label]) => button(label, () => run(async () => {
      await Linking.openURL("https://videojob.smarbiz.sbs/" + path + (en ? "#english" : ""));
    }))),
  );
  async function privacyView(data?: object) {
    setPrivacy(await api<Privacy>("privacy/", data));
    setUpdates(undefined);
    go("privacy");
    if (profile?.adult) setUpdates(await api<Updates>("network/"));
  }
  async function block(company: number, enabled: boolean, returnToPrivacy = false) {
    const updated = await api<Profile>("companies/" + company + "/block/", {
      enabled,
    });
    if (profile)
      identify({
        ...profile,
        blocked: updated.blocked,
        following: updated.following,
      });
    set([]);
    inbox([]);
    read([]);
    open(undefined);
    if (enabled && !returnToPrivacy) await load();
    else await privacyView();
  }
  async function resumeView(data?: object) {
    const rows = await api<Resume[]>("cvs/", data);
    setResumes(rows);
    if (data) identify(await api<Profile>("me/"));
    go("resumes");
  }
  async function ownDocuments() {
    setOwnAssets(await api<Asset[]>("assets/"));
    go("documents");
  }
  const [clip, editClip] = useState<{kind:string; item:DocumentPicker.DocumentPickerAsset}>();
  async function pickDocument(kind: string) {
    if (sandbox || !profile?.adult) return;
    const type = kind === "photo" ? ["image/jpeg", "image/png"] : ["intro","job"].includes(kind) ? ["video/*"] : ["application/pdf"];
    const picked = await DocumentPicker.getDocumentAsync({type, multiple: false, copyToCacheDirectory: true});
    if (picked.canceled) return;
    const item = picked.assets[0];
    const max = (kind === "photo" ? 4 : ["intro","job"].includes(kind) ? 100 : 10) * 1024 * 1024;
    if (item.size !== undefined && (item.size <= 0 || item.size > max)) {
      Alert.alert(t("Dateigröße prüfen", "Check file size")); return;
    }
    if (kind === "intro" || kind === "job") { editClip({kind,item}); return; }
    await sendDocument(kind,item);
  }
  async function pickVideo(kind: string, source: "camera" | "gallery") {
    if (sandbox || !profile?.adult) return;
    const maxDuration = kind === "intro" ? 90 : 180;
    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: ["videos"], allowsEditing: false, videoMaxDuration: maxDuration, quality: 1,
    };
    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        const title = t("Kamerazugriff erforderlich", "Camera access required");
        const message = t("Erlaube den Kamerazugriff, um ein Video aufzunehmen.", "Allow camera access to record a video.");
        Alert.alert(title, message, permission.canAskAgain ? undefined : [
          { text: t("Abbrechen", "Cancel"), style: "cancel" },
          { text: t("Einstellungen", "Settings"), onPress: () => void run(() => Linking.openSettings()) },
        ]);
        return;
      }
    }
    const result = source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if(result.canceled)return;
    const a=result.assets[0];
    if(a.fileSize!==undefined&&(a.fileSize<=0||a.fileSize>100*1024*1024)){
      Alert.alert(t("Dateigröße prüfen","Check file size"));return;
    }
    if(a.duration!==undefined&&a.duration!==null&&a.duration>maxDuration*1000){
      Alert.alert(t("Video ist zu lang","Video is too long"));return;
    }
    editClip({kind,item:{uri:a.uri,name:a.fileName||"video.mp4",mimeType:a.mimeType||"video/mp4",size:a.fileSize,lastModified:Date.now()}});
  }
  async function sendDocument(kind:string,item:DocumentPicker.DocumentPickerAsset,recipe?:string) {
    const form = new FormData();
    if (recipe) form.append("recipe",recipe);
    form.append("kind", kind);
    form.append("file", {uri: item.uri, name: item.name, type: item.mimeType || "application/octet-stream"} as unknown as Blob);
    await api("assets/", form);
    editClip(undefined);
    await ownDocuments();
  }
  function picture(id: string, label: string) {
    return (
      <Image
        accessibilityLabel={label}
        resizeMode="contain"
        style={{ width: 100, height: 100 }}
        source={{
          uri: root + "assets/" + id + "/image.jpg",
          cache: "reload",
          headers: {
            Authorization: "Bearer " + token,
            "Cache-Control": "no-store",
          },
        }}
      />
    );
  }
  function screen() {
    if (!profile) return null;
    switch (page) {
      case "legal":
        return (
          <>
            {txt(t("Rechtliche Informationen", "Legal information"), true)}
            {legalLinks()}
            {profile.adult && !sandbox && <ProviderLogin api={api} en={en} signedIn onLogin={start} run={run} />}
            {legalPolicy && legalPolicy.version !== profile.legal_version &&
              primary(t("Version bestätigen", "Confirm version") + " " + legalPolicy.version, () => confirm(
                t("Version bestätigen", "Confirm version") + " " + legalPolicy.version,
                t(
                  "Ich akzeptiere die Nutzungsbedingungen und habe die Datenschutzerklärung gelesen.",
                  "I accept the terms and have read the privacy policy.",
                ),
                async () => {
                  await api("identity/policy/", {
                    consent: true, policy_version: legalPolicy.version, language: en ? "en" : "de",
                  });
                  identify(await api<Profile>("me/"));
                },
              ))}
          </>
        );
      case "erase":
        return (
          <>
            {txt(t("Konto löschen", "Delete account"), true)}
            {txt(t(
              "Diese Aktion ist endgültig. Wenn du eine Firma verwaltest, bearbeitet der Support deinen Antrag.",
              "This action is permanent. If you own a company account, support will review your request.",
            ))}
            <Input
              secureTextEntry
              autoComplete="current-password"
              maxLength={128}
              accessibilityLabel={t("Aktuelles Passwort", "Current password")}
              placeholder={t("Aktuelles Passwort", "Current password")}
              value={erasurePassword}
              onChangeText={setErasurePassword}
            />
            <Button
              label={t("Löschung bestätigen", "Confirm deletion")}
              variant="danger"
              disabled={busy || !erasurePassword}
              action={() => confirm(
                t("Konto löschen", "Delete account"),
                t("Möchtest du die Kontolöschung bestätigen?", "Confirm deletion of your VideoJob account?"),
                async () => {
                  try {
                    const result = await api<{ status: string } | undefined>("me/", {
                      password: erasurePassword, consent: true,
                    }, "DELETE");
                    if (result?.status === "review_requested") {
                      Alert.alert(t("Dein Löschantrag ist beim Support eingegangen.", "Support received your deletion request."));
                    } else {
                      clear();
                      await SecureStore.deleteItemAsync("session");
                      Alert.alert(t("Konto gelöscht", "Account deleted"));
                    }
                  } finally {
                    setErasurePassword("");
                  }
                },
              )}
            />
          </>
        );
      case "billing":
        return <Billing key={token} api={api} candidate={candidate} en={en} color={color} internalDemo={__DEV__ && !sandbox}/>;
      case "community":
        return <Community key={token} api={api} jobs={items} candidate={candidate} en={en} color={color}/>;
      case "alerts":
        return <AlertsScreen status={status} key={token} api={api} en={en} color={color} openApplication={id=>run(()=>view({id}))}/>;
      case "assistant":
        return <Assistant key={token} api={api} profile={profile} jobs={items} en={en} color={color}
          onStoryboard={candidate ? undefined : (text) => {setStoryboard(text);run(ownDocuments);}}
          onResume={()=>run(()=>resumeView())}
          onApplication={async(id,text)=>{
            if (!candidate||!profile.adult||!profile.profession.trim()||!profile.city.trim()) throw Error();
            const pos=items.findIndex(j=>j.id===id);
            if(pos<0)throw Error();
            const rows=await api<Job[]>("jobs/?job="+id);
            if(rows.length!==1||rows[0].id!==id)throw Error();
            files(safeDocuments(await api<Asset[]>("assets/")));
            set(old=>old.map(j=>j.id===id?rows[0]:j));move(pos);
            choose([]);answer(rows[0].questions.map(()=>""));write(text.slice(0,1500));go("apply");
          }}/>; 
      case "vacancies":
        return <Vacancies key={token} api={api} en={en} run={run}
          videos={() => run(ownDocuments)} candidates={(vacancy) => run(() => deck(0, vacancy))} />;
      case "candidates":
        if (!deckJob) return null;
        return (
          <>
            {txt(deckJob.title, true)}
            {!cards.length &&
              txt(t("Keine weiteren Profile", "No further profiles"))}
            {cards.map((c, i) => (
              <View key={c.alias} style={card}>
                {txt(
                  "#" +
                    (offset + i + 1) +
                    " · " +
                    ([c.profession, c.city].filter(Boolean).join(" · ") ||
                      t("Anonym", "Anonymous")),
                )}
                {txt(
                  c.availability === "open"
                    ? t("Offen", "Open to offers")
                    : t("Aktiv", "Active"),
                )}
                {!!c.recommendation?.length&&txt(t("Passende Berufsbegriffe","Relevant occupation terms")+" · "+c.recommendation.join(", "))}
                {c.requested
                  ? txt(t("Angefragt", "Requested"))
                  : button(t("Einladen", "Invite"), () =>
                      confirm(
                        t("Einladen", "Invite"),
                        deckJob.title + " · #" + (offset + i + 1),
                        async () => {
                          await api(
                            "jobs/" + deckJob.id + "/candidates/?offset=" + offset,
                            { alias: c.alias },
                          );
                          await deck(offset, deckJob);
                        },
                      ),
                    )}
              </View>
            ))}
            {offset > 0 &&
              button(t("Vorherige", "Previous"), () =>
                run(() => deck(offset - 50, deckJob)),
              )}
            {cards.length === 50 &&
              button(t("Weitere", "More"), () => run(() => deck(offset + 50, deckJob)))}
          </>
        );
      case "calendar":
        return (
          schedule && (
            <>
              {txt(t("Kalender", "Calendar"), true)}
              {schedule.bookings.length > 0 && button(
                t("Interviews als Kalenderdatei teilen", "Share interviews as a calendar file"),
                () => run(() => shareCalendarCopy(root, token)),
              )}
              {profile.adult && !sandbox && <CalendarSubscription api={api} en={en} run={run} />}
              {profile.adult && !sandbox && <PushReminders api={api} en={en} run={run} />}
              {button(
                (schedule.enabled ? "✓ " : "") +
                  t("Erinnerungen für 24 Stunden", "24-hour reminders"),
                () => run(() => bookings(!schedule.enabled)),
              )}
              {schedule.push&&<>
                {txt(t("Push-Simulation · kein externer Versand","Push simulation · no external delivery"),true)}
                {button((schedule.push.enabled?"✓ ":"")+t("Testgerät verbinden","Connect test device"),()=>run(async()=>{await api("hiring/destination/",{action:schedule.push?.enabled?"disable":"enable"});await bookings();}))}
                {schedule.push.enabled&&button(t("Testgerät widerrufen","Revoke test device"),()=>run(async()=>{await api("hiring/destination/",{action:"invalidate"});await bookings();}))}
                {txt(schedule.push.invalid?t("Gerät ungültig","Invalid device"):t("Simulierte Erinnerungen: ","Simulated reminders: ")+schedule.push.receipts)}
              </>}
              {button(t("Aktualisieren","Refresh"),()=>run(()=>bookings()))}
              {schedule.due.map((d) => (
                <View key={d.id}>
                  {txt(
                    d.application__job__title + " · " + stamp(d.starts!),
                    true,
                  )}
                </View>
              ))}
              {!schedule.bookings.length &&
                txt(t("Keine Termine", "No meetings"))}
              {schedule.bookings.map((b) => (
                <View key={b.id} style={card}>
                  {txt(
                    formats[b.meeting] +
                      " · " +
                      stamp(b.starts!) +
                      (b.ends ? " – " + stamp(b.ends) : ""),
                  )}
                  {txt(b.text)}
                  {button(
                    b.application__job__title || t("Bewerbung öffnen","Open application"),
                    () => run(() => view({ id: b.application_id })),
                  )}
                </View>
              ))}
            </>
          )
        );
      case "privacy":
        return (
          privacy && (
            <>
              {txt(t("Datenschutz", "Privacy"), true)}
              {profile.adult && typeof privacy.application_mail === "boolean" &&
                button(
                  (privacy.application_mail ? "✓ " : "") + t("Bewerbungsupdates per E-Mail", "Application updates by email"),
                  () => confirm(
                    t("E-Mail-Einstellung ändern", "Change email preference"),
                    privacy.application_mail ? t("E-Mails abbestellen", "Turn off email updates") :
                      t("Bewerbungsupdates per E-Mail erhalten", "Receive application updates by email"),
                    () => privacyView({ action: "application_mail", enabled: !privacy.application_mail }),
                  ),
                )}
              {profile.adult &&
                row(
                  ...(
                    ["daily", "visits", "learning", "deadlines"] as const
                  ).map((action) =>
                    button(
                      (privacy[action] ? "✓ " : "") +
                        (action === "learning"
                          ? t(
                              "Aus Likes und Überspringen lernen",
                              "Learn from likes and skipped jobs",
                            )
                          : action === "deadlines"
                            ? t("Fristen gemerkter Jobs", "Saved job deadlines")
                            : action === "daily"
                              ? t("Tägliche Vorschläge", "Daily suggestions")
                              : t(
                                  "Profilbesuche erfassen",
                                  "Record profile visits",
                                )),
                      () =>
                        confirm(
                          t("Änderung bestätigen", "Confirm change"),
                          privacy[action]
                            ? t("Einwilligung widerrufen", "Revoke consent")
                            : t("Einwilligung erteilen", "Give consent"),
                          () =>
                            privacyView({ action, enabled: !privacy[action] }),
                        ),
                    ),
                  ),
                )}
              {button(
                t("Empfehlungen zurücksetzen", "Reset recommendations"),
                () =>
                  confirm(
                    t("Zurücksetzen", "Reset"),
                    t(
                      "Likes, Ansichten und übersprungene Stellen löschen?",
                      "Delete likes, views and skipped job signals?",
                    ),
                    async () => {
                      await api("reset/", { consent: true });
                      await load();
                    },
                  ),
              )}
              {privacy.visits &&
                updates?.visits.map((v, i) => (
                  <View key={i}>{txt(v.day + " · " + v.company__name)}</View>
                ))}
              {privacy.deadlines &&
                updates?.deadlines.map((v) => (
                  <View key={"d" + v.id}>
                    {button(v.title + " · " + stamp(v.expires), () =>
                      run(() =>
                        load({
                          ...initialFilters,
                          mode: "saved",
                          job: String(v.id),
                        }),
                      ),
                    )}
                  </View>
                ))}
              {privacy.daily &&
                updates?.daily.map((v) => (
                  <View key={"j" + v.id}>
                    {button(v.title + " · " + v.city, () =>
                      run(() => load({ ...initialFilters, job: String(v.id) })),
                    )}
                  </View>
                ))}
              {field(t("Arbeitgebername", "Employer name"), employerName, setEmployerName, 100)}
              {button(t("Arbeitgeber suchen", "Find employer"), () => run(async () => {
                const name = employerName.trim();
                if (name.length < 2) {
                  Alert.alert(t("Mindestens zwei Zeichen eingeben", "Enter at least two characters"));
                  return;
                }
                setEmployers(undefined);
                setEmployers(await api("privacy/companies/", { q: name }));
              }))}
              {employers?.length === 0 && txt(t("Keine Arbeitgeber gefunden", "No employers found"))}
              {employers?.map((company) => (
                <View key={company.id}>
                  {button(t("Blockieren", "Block") + " · " + company.name, () =>
                    confirm(t("Unternehmen blockieren", "Block company"), company.name, async () => {
                      await block(company.id, true, true);
                      setEmployers((current) => current?.filter((item) => item.id !== company.id));
                    }))}
                </View>
              ))}
              {txt(t("Blockierte Unternehmen", "Blocked companies"), true)}
              {privacy.blocked.map((c) => (
                <View key={c.id}>
                  {button(c.name + " · " + t("Freigeben", "Unblock"), () =>
                    confirm(t("Freigeben", "Unblock"), c.name, () =>
                      block(c.id, false),
                    ),
                  )}
                </View>
              ))}
            </>
          )
        );
      case "documents":
        return <>
          {txt(t("Meine Dateien", "My documents"), true)}
          {sandbox && txt(t("Uploads sind in der Demo deaktiviert.", "Uploads are disabled in the demo."))}
          {clip && profile.adult && !sandbox && <ClipEditor key={clip.item.uri} uri={clip.item.uri}
            intro={clip.kind==="intro"} en={en} busy={busy} cancel={()=>editClip(undefined)}
            save={recipe=>run(()=>sendDocument(clip.kind,clip.item,recipe))}/>}
          {!clip && !candidate && !sandbox && profile.adult && <StoryStudio api={api} en={en}
            storyboard={storyboard} run={run} refresh={ownDocuments} />}
          {!clip && !sandbox && profile.adult && row(...(candidate ? [
            ["photo", t("Profilfoto", "Profile photo")], ["cv", "CV"],
            ["certificate", t("Zeugnis", "Certificate")], ["intro", t("Vorstellungsvideo", "Introduction video")]
          ] : [["job",t("Jobvideo","Job video")]]).map(([kind, label]) => button(label + " +", () => run(() => pickDocument(kind)))))}
          {!clip && !sandbox && profile.adult && row(
            button(t("Video aufnehmen", "Record video"), () => run(() => pickVideo(candidate ? "intro" : "job", "camera"))),
            button(t("Video aus Galerie", "Video from gallery"), () => run(() => pickVideo(candidate ? "intro" : "job", "gallery"))),
          )}
          {button(t("Aktualisieren", "Refresh"), () => run(ownDocuments))}
          {ownAssets.filter(a => (candidate ? ["photo","cv","certificate","intro"] : ["job"]).includes(a.kind)).map(a => <View key={a.id} style={card}>
            {txt(({photo: t("Profilfoto", "Profile photo"), cv: "CV", certificate: t("Zeugnis", "Certificate"), intro: t("Vorstellungsvideo", "Introduction video"), job:t("Jobvideo","Job video")})[a.kind] + " · " + (a.created?stamp(a.created):String(ownAssets.indexOf(a)+1)), true)}
            {txt(({ready: t("Bereit", "Ready"), queued: t("Wartet", "Queued"), processing: t("Wird verarbeitet", "Processing"), quarantine: t("Gesperrt", "Quarantined")})[a.state] || a.state)}
            {!!a.moderation_note&&txt(t("Prüfentscheidung","Review decision")+" · "+
              (a.moderation_note === "recruitment_payment_request"
                ? t("Mögliche Zahlungsaufforderung erkannt. Du kannst eine Prüfung beantragen.", "Possible payment solicitation detected. You can request a review.")
                : a.moderation_note))}
            {a.state==="held"&&a.appeal&&txt(t("Einspruch eingereicht","Appeal submitted"))}
            {a.state==="held"&&!a.appeal&&!sandbox&&profile.adult&&<>
              {field(t("Begründung des Einspruchs","Appeal reason"),appealDraft[a.id]||"",value=>setAppealDraft(old=>({...old,[a.id]:value})),1000)}
              {button(t("Einspruch einreichen","Submit appeal"),()=>confirm(t("Einspruch bestätigen","Confirm appeal"),t("Die Datei bleibt bis zur Entscheidung gesperrt.","The file stays blocked until review."),async()=>{
                if(!appealDraft[a.id]?.trim())return;
                await api("assets/"+a.id+"/appeal/",{reason:appealDraft[a.id].trim(),consent:true});
                setAppealDraft(old=>({...old,[a.id]:""}));await ownDocuments();
              }))}
            </>}
            {a.state === "ready" && a.kind === "photo" && picture(a.id, t("Profilfoto", "Profile photo"))}
            {a.state === "ready" && ["intro","job"].includes(a.kind) && button(t("Vorschau", "Preview"), () => setAssetPreview(assetPreview === a.id ? "" : a.id))}
            {a.state === "ready" && ["intro","job"].includes(a.kind) && assetPreview === a.id && <View style={{height: 280}}><VideoPreview id={a.id} token={token}/></View>}
            {a.state === "ready" && a.kind === "cv" && button(t("PDF-Text als privaten Entwurf öffnen", "Open PDF text as a private draft"), () =>
              confirm(t("Text lesen", "Read text"), t("Nur für deinen privaten Entwurf. Keine automatische Veröffentlichung.", "For your private draft only. Nothing is published automatically."), async () => {
                const data = await api<{text:string}>("assets/" + a.id + "/extract/", {consent:true});
                setText(data.text.slice(0,5000)); setTitle(t("PDF-Entwurf", "PDF draft")); await resumeView();
              }))}
            {a.state === "ready" && button(a.approved ? t("Freigabe widerrufen", "Revoke approval") : t("Freigeben", "Approve"), () =>
              confirm(a.approved ? t("Widerrufen", "Revoke") : t("Freigeben", "Approve"), t("Dateifreigabe ändern?", "Change file approval?"), async () => {
                await api("assets/" + a.id + "/approve/", {consent: !a.approved}); await ownDocuments();
              }))}
            {button(t("Löschen", "Delete"), () => confirm(t("Löschen", "Delete"), t("Datei endgültig löschen?", "Delete file permanently?"), async () => {
              await api("assets/" + a.id + "/approve/", undefined, "DELETE"); setAssetPreview(""); await ownDocuments();
            }))}
          </View>)}
        </>;
      case "resumes":
        return (
          <>
            {txt(t("Lebensläufe", "CVs"), true)}
            {field(t("Titel", "Title"), cvTitle, setTitle, 80)}
            {field(t("Entwurf", "Draft"), cvText, setText, 5000)}
            {button(t("Neuen Entwurf speichern", "Save new draft"), () =>
              run(async () => {
                await resumeView({
                  action: "create",
                  title: cvTitle.trim(),
                  body: cvText.trim(),
                });
                setText("");
                setTitle("");
              }),
            )}
            {resumes.map((cv) => (
              <View key={cv.id} style={card}>
                {txt(cv.title, true)}
                {txt(cv.body)}
                {profile.preferences.cv === cv.body &&
                  txt(t("Im Profil aktiv", "Active in profile"))}
                {button(t("Als Entwurf kopieren", "Copy to draft"), () => {
                  setText(cv.body);
                  setTitle("");
                })}
                {row(
                  ...([cv.approved ? "use" : "approve", "delete"] as const).map(
                    (action) => {
                      const label =
                        action === "use"
                          ? t(
                              "Für künftige Bewerbungen nutzen",
                              "Use for future applications",
                            )
                          : action === "approve"
                            ? t("Version genehmigen", "Approve version")
                            : t("Löschen", "Delete");
                      return button(label, () =>
                        confirm(
                          label,
                          cv.title +
                            "\n" +
                            (action === "delete"
                              ? t(
                                  "Auch aus dem aktiven Profil entfernen. Gesendete Bewerbungen bleiben unverändert.",
                                  "Also remove from the active profile. Submitted applications stay unchanged.",
                                )
                              : cv.body.slice(0, 200)),
                          async () => {
                            const data = resumeAction(action, cv);
                            if (data) await resumeView(data);
                          },
                        ),
                      );
                    },
                  ),
                )}
              </View>
            ))}
          </>
        );
      case "details":
        return (
          <>
            {txt(job.title, true)}
            {job.sponsored&&txt(t("Anzeige","Sponsored"),true)}
            {job.organization.premium&&txt(t("Premium-Unternehmensprofil","Premium company profile"),true)}
            {txt(
              [job.organization.name, job.city, job.country, job.industry]
                .filter(Boolean)
                .join(" · "),
            )}
            {txt(job.description)}
            {!!job.match_reasons?.length && txt(
              t("Warum diese Stelle?", "Why this vacancy?") + " · " + job.match_reasons.map((reason) => ({
                occupation:t("Wunschberuf","Preferred role"), location:t("Gewünschter Arbeitsort","Preferred location"),
                pay:t("Gehaltswunsch","Pay preference"), schedule:t("Arbeitsmodell","Work preference"),
              } as Record<string,string>)[reason]).filter(Boolean).join(" · "),
            )}
            {candidate&&<SalaryComparison key={job.id} api={api} job={job} en={en} color={color}/>}
            {job.expires && txt(t("Frist ", "Deadline ") + stamp(job.expires))}
            {job.benefits.length > 0 && txt(job.benefits.join(" · "))}
            {profile.adult &&
              job.organization.logo &&
              picture(job.organization.logo, "Logo")}
            {job.organization.description && txt(job.organization.description)}
            {candidate && button(t("Unternehmensprofil", "Company profile"), () =>
              run(async () => {
                setCompanyOverview(undefined); setCompanyClip("");
                setCompanyOverview(await api<CompanyOverview>("companies/" + job.company + "/"));
              }))}
            {candidate && companyOverview?.id === job.company && (
              <View style={{ gap: 8 }}>
                {txt(companyOverview.name, true)}
                {companyOverview.approved && txt(t("Verifiziert", "Verified"))}
                {txt(companyOverview.followers + " " + t("Follower", "Followers"))}
                {txt(companyOverview.description)}
                {!!companyOverview.locations?.length && txt(t("Standorte", "Locations") + ": " + companyOverview.locations.join(" · "))}
                {txt(t("Aktuelle Stellen", "Current vacancies"), true)}
                {companyOverview.jobs.map((vacancy) => <View key={vacancy.id}>
                  {txt(vacancy.title + " · " + vacancy.city + " · " + vacancy.country)}
                  {row(...vacancy.videos.map((id,i)=>button("Video "+(i+1),()=>setCompanyClip(companyClip===id?"":id))))}
                  {vacancy.videos.includes(companyClip) && <View style={{height:280}}><VideoPreview key={companyClip} id={companyClip} token={token}/></View>}
                </View>)}
                {txt(t("Bewertungen","Reviews"),true)}
                {(companyOverview.reviews||[]).map(review=><View key={review.id}>
                  {txt((review.kind==="employee"?t("Mitarbeit","Employment"):t("Bewerbungsprozess","Application process"))+" · "+review.score+"/5",true)}
                  {txt(review.body)}
                  {profile.adult && button(t("Bewertung melden","Report review"),()=>confirm(t("Melden","Report"),review.body,async()=>{await api("network/",{action:"flag",id:review.id});Alert.alert(t("Gemeldet","Reported"));}))}
                </View>)}
              </View>
            )}
            {!(companyOverview?.id === job.company && companyClip) && job.videos[preview] && (
              <View style={{ height: height * 0.48 }}>
                <VideoPreview
                  key={job.videos[preview]}
                  id={job.videos[preview]}
                  token={token}
                />
              </View>
            )}
            {job.videos.length > 1 &&
              row(
                ...job.videos.map((id, i) =>
                  button((i === preview ? "✓ " : "") + "Video " + (i + 1), () =>
                    selectVideo(i),
                  ),
                ),
              )}
            {profile.adult&&<ShiftPanel key={job.id} api={api} job={job.id} candidate={candidate} en={en} color={color}/>}
            {candidate &&
              primary(t("Bewerbung prüfen", "Review application"), () =>
                act("apply"),
              )}
            {candidate && (
              <>
                {field(t("Ordner", "Folder"), folder, setFolder, 60)}
                {button(t("Im Ordner speichern", "Save to folder"), () =>
                  run(async () => {
                    await api("jobs/" + job.id + "/save/", {
                      enabled: true,
                      folder: folder.trim(),
                    });
                    await load();
                  }),
                )}
                {field(
                  t("Meldegrund", "Report reason"),
                  reason,
                  setReason,
                  1000,
                )}
                {button(t("Stelle melden", "Report job"), () =>
                  confirm(t("Melden", "Report"), reason, async () => {
                    await api("jobs/" + job.id + "/report/", {
                      reason: reason.trim(),
                    });
                    setReason("");
                    Alert.alert(t("Gemeldet", "Reported"));
                  }),
                )}
                {button(t("Unternehmen blockieren", "Block company"), () =>
                  confirm(t("Blockieren", "Block"), job.organization.name, () =>
                    block(job.company, true),
                  ),
                )}
              </>
            )}
            {candidate &&
              button(t("Teilen", "Share"), () =>
                run(async () => {
                  await Share.share({
                    message:
                      job.title +
                      " " +
                      root.replace(/api\/$/, "") +
                      "#job=" +
                      job.id,
                  });
                }),
              )}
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
                {a.kind === "photo" &&
                  picture(a.id, t("Profilfoto", "Profile photo"))}
                {button(
                  (documents.includes(a.id) ? "✓ " : "") +
                    (a.kind === "photo"
                      ? t("Profilfoto teilen", "Share profile photo")
                      : a.kind === "cv"
                        ? t("Lebenslauf", "CV")
                        : a.kind === "intro"
                          ? t("Vorstellungsvideo teilen", "Share introduction video")
                          : t("Zeugnis", "Certificate")) +
                    " · " +
                    (a.created?stamp(a.created):String(assets.indexOf(a)+1)),
                  () => choose(chooseAsset(documents, a, assets)),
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
            {txt(t("Arbeitsmodell", "Employment type"))}
            {row(...[["",t("Nicht angegeben","Not specified")],["full",t("Vollzeit","Full time")],["part",t("Teilzeit","Part time")],["mini","Minijob"],["apprenticeship",t("Ausbildung","Apprenticeship")],["internship",t("Praktikum","Internship")],["temporary",t("Befristet","Temporary")]].map(([value,label]) =>
              button((employment===value?"✓ ":"")+label,()=>setEmployment(value))))}
            {([
              ["first_name",t("Vorname","First name"),80],["last_name",t("Nachname","Last name"),80],
              ["phone",t("Telefon","Phone"),32],["current",t("Aktueller Beruf","Current role"),120],
              ["education",t("Ausbildung und Studium","Education"),500],["training",t("Berufsausbildung","Vocational training"),500],
              ["licence",t("Führerschein","Driving licence"),80],["portfolio","Portfolio URL",500],
              ["years",t("Berufsjahre","Years worked"),3],["distance",t("Entfernung in km","Distance in km"),5],
              ["cities",t("Weitere Arbeitsorte","Additional cities"),1000],["interests",t("Weitere Wunschberufe","Additional interests"),800]
            ] as [ExtraProfileKey,string,number][]).map(([key,label,max]) => <View key={key}>{field(label,extraPrefs[key],value=>setExtraPrefs({...extraPrefs,[key]:value}),max)}</View>)}
            {field(
              t("Kenntnisse, kommagetrennt", "Skills, comma separated"),
              skills,
              train,
              2400,
            )}
            {field(
              t("Sprachen, kommagetrennt", "Languages, comma separated"),
              languages,
              setLanguages,
              1000,
            )}
            {txt(t("Beruf und Gehalt", "Career and salary"), true)}
            {field(t("Brutto von", "Minimum gross"), workPrefs.salary, (salary) => setWorkPrefs({ ...workPrefs, salary }), 8)}
            {field(t("Brutto bis", "Maximum gross"), workPrefs.maximum, (maximum) => setWorkPrefs({ ...workPrefs, maximum }), 8)}
            {row(...["EUR", "CHF"].map((currency) =>
              button((workPrefs.currency === currency ? "✓ " : "") + currency,
                () => setWorkPrefs({ ...workPrefs, currency }))))}
            {row(...[["hour", t("Stunde", "Hour")], ["month", t("Monat", "Month")], ["year", t("Jahr", "Year")]].map(([period, label]) =>
              button((workPrefs.period === period ? "✓ " : "") + label,
                () => setWorkPrefs({ ...workPrefs, period }))))}
            {field(t("Wochenstunden", "Weekly hours"), workPrefs.hours, (hours) => setWorkPrefs({ ...workPrefs, hours }), 3)}
            {field(t("Frühester Beginn (JJJJ-MM-TT)", "Earliest start (YYYY-MM-DD)"), workPrefs.start, (start) => setWorkPrefs({ ...workPrefs, start }), 10)}
            {txt(t("Arbeitserlaubnis", "Work permit"))}
            {row(...["DE", "AT", "CH"].map((country) =>
              button((workPrefs.permits.includes(country) ? "✓ " : "") + country,
                () => setWorkPrefs({ ...workPrefs, permits: workPrefs.permits.includes(country)
                  ? workPrefs.permits.filter((value) => value !== country)
                  : [...workPrefs.permits, country] }))))}
            {button((workPrefs.relocate ? "✓ " : "") + t("Umzugsbereit", "Willing to relocate"),
              () => setWorkPrefs({ ...workPrefs, relocate: !workPrefs.relocate }))}
            {txt(t("Verfügbarkeit", "Availability"))}
            {row(
              ...["active", "open", "unavailable"].map((item, i) =>
                button(
                  (availability === item ? "✓ " : "") +
                    [
                      t("Aktiv", "Active"),
                      t("Offen", "Open to offers"),
                      t("Pausiert", "Unavailable"),
                    ][i],
                  () => setAvailability(item),
                ),
              ),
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
                {txt(
                  t(
                    "Direktbewerbung teilt Profil, E-Mail und Lebenslauf beim Wischen nach rechts oder Tippen ohne Rückfrage. Für Anhänge zuerst Details öffnen.",
                    "Instant apply shares profile, email and CV on right swipe or tap without confirmation. Open details first for attachments.",
                  ),
                )}
                {button(
                  (instant ? "✓ " : "") + t("Direktbewerbung", "Instant apply"),
                  () => enableInstant(!instant),
                )}
              </>
            )}
            {primary(t("Speichern", "Save"), () =>
              run(async () => {
                const p = await api<Profile>(
                  "me/",
                  {
                    profession,
                    city,
                    employment,
                    visibility,
                    availability,
                    preferences: {
                      ...workPreferencePatch(workPrefs),
                      ...extraProfilePatch(extraPrefs),
                      languages: tags(languages),
                      skills: tags(skills),
                      instant: visibility === "visible" && instant,
                    },
                  },
                  "PATCH",
                );
                identify(p);
                await load();
              }),
            )}
          </>
        );
      case "support":
        return <>
          {txt(t("Hilfe und Support", "Help and support"), true)}
          {field(t("Betreff", "Subject"), ticketSubject, setTicketSubject, 120)}
          {field(t("Anliegen", "Issue"), ticketBody, setTicketBody, 4000)}
          {button(t("Supportanfrage senden", "Send support request"), () => run(async () => {
            if (!ticketSubject.trim() || !ticketBody.trim()) return;
            await api("support/", { subject: ticketSubject.trim(), body: ticketBody.trim() });
            setTicketSubject(""); setTicketBody("");
            setTickets(await api<SupportTicket[]>("support/"));
          }))}
          {button(t("Aktualisieren", "Refresh"), () => run(async () => setTickets(await api<SupportTicket[]>("support/"))))}
          {tickets.map(ticket => <View key={ticket.id} style={card}>
            {txt("#" + ticket.id + " · " + (ticket.resolved ? t("Erledigt", "Resolved") : t("Offen", "Open")))}
            {txt(ticket.subject, true)}{txt(ticket.body)}
            {!!ticket.response && <>{txt(t("Antwort vom Support", "Support response"), true)}{txt(ticket.response)}</>}
          </View>)}
        </>;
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
              ...(draft.mode === "saved"
                ? { folder: t("Ordner", "Folder") }
                : {}),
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
            {txt(t("Beschäftigungsart", "Employment type"), true)}
            {row(
              ...[
                ["", t("Alle", "All")],
                ["full", t("Vollzeit", "Full time")],
                ["part", t("Teilzeit", "Part time")],
                ["mini", t("Minijob", "Mini-job")],
                ["apprenticeship", t("Ausbildung", "Apprenticeship")],
                ["internship", t("Praktikum", "Internship")],
                ["temporary", t("Befristet", "Temporary")],
              ].map(([employment, label]) =>
                button(
                  (draft.employment === employment ? "✓ " : "") + label,
                  () => edit({ ...draft, employment }),
                ),
              ),
            )}
            {txt(t("Arbeitsland", "Country of work"), true)}
            {row(
              ...[
                ["", t("Alle Länder (DACH)", "All countries (DACH)")],
                ["DE", t("Deutschland", "Germany")],
                ["AT", t("Österreich", "Austria")],
                ["CH", t("Schweiz", "Switzerland")],
              ].map(([country, label]) =>
                button(
                  (draft.country === country ? "✓ " : "") + label,
                  () => edit({ ...draft, country }),
                ),
              ),
            )}
            {draft.salary.trim() !== "" && (
              <>
                {row(
                  ...["EUR", "CHF"].map((currency) =>
                    button(
                      (draft.currency === currency ? "✓ " : "") + currency,
                      () => edit({ ...draft, currency }),
                    ),
                  ),
                )}
                {row(
                  ...["hour", "month", "year"].map((period, i) =>
                    button(
                      (draft.period === period ? "✓ " : "") +
                        [
                          t("Stunde", "Hour"),
                          t("Monat", "Month"),
                          t("Jahr", "Year"),
                        ][i],
                      () => edit({ ...draft, period }),
                    ),
                  ),
                )}
              </>
            )}
            {row(
              button((draft.remote ? "✓ " : "") + "Remote", () =>
                edit({ ...draft, remote: draft.remote ? "" : "true" }),
              ),
              button(t("Zurücksetzen", "Reset"), () => edit(initialFilters)),
              primary(t("Suchen", "Search"), () => run(() => load(draft))),
            )}
          </>
        );
      case "inbox":
        return (
          <>
            <Input accessibilityLabel={t("Bewerbungen suchen","Search applications")} placeholder={t("Stelle, Firma oder Ort","Job, company or city")} value={inboxSearch} onChangeText={setSearch} returnKeyType="search" onSubmitEditing={()=>run(()=>list())}/>
            {row(button(t("Suchen","Search"),()=>run(()=>list())),button((unreadOnly?"✓ ":"")+t("Ungelesen","Unread"),()=>{onlyUnread(!unreadOnly);run(()=>list(false,inboxSearch,!unreadOnly))}))}
            {candidate && profile.adult && <MyShifts api={api} en={en} color={color}/>}
            {invites.map((inv) => (
              <View key={inv.id} style={card}>
                {txt(inv.job__title + " · " + inv.job__company__name, true)}
                {txt(stamp(inv.created))}
                {button(t("Einladung annehmen", "Accept invitation"), () =>
                  confirm(
                    t("Match bestätigen", "Confirm match"),
                    t(
                      "Neue Bewerbungen bleiben bis zur Freigabe anonym. Bestehende Bewerbungen behalten ihre Sichtbarkeit.",
                      "New applications stay anonymous until disclosure. Existing applications retain visibility.",
                    ),
                    async () => {
                      const receipt = await api<{ id: number }>(
                        "requests/" + inv.id + "/accept/",
                        { consent: true },
                      );
                      setInvites(invites.filter((i) => i.id !== inv.id));
                      set([]);
                      await view(receipt);showChat(true);
                    },
                  ),
                )}
              </View>
            ))}
            {!apps.length && txt(t("Keine Bewerbungen", "No applications"))}
            {apps.map((a) => (
              <View key={a.id} style={[card,{gap:8}]}>
                {txt((candidate?a.company:a.profile.profession||t("Bewerberprofil","Applicant"))+" · "+status(a.status))}
                {txt(a.job+(a.city?" · "+a.city:""),true)}
                {a.preview&&<Text numberOfLines={2} style={{color:a.unread?color:colors.muted,fontWeight:a.unread?"700":"400"}}>{stamp(a.preview.at)} · {a.preview.text}</Text>}
                {row(button(t("Bewerbung","Application"),()=>run(()=>view(a))),button("Chat"+(a.unread?" · "+a.unread:""),()=>run(async()=>{await view(a);showChat(true)})))}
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
              {primary("Chat",()=>showChat(true))}
              {candidate && profile.adult && thread.job_id > 0 && (
                <ShiftPanel key={thread.job_id} api={api} job={thread.job_id} candidate en={en} color={color}
                  applicationEligible={!thread.anonymous && !["withdrawn", "closed", "rejected"].includes(thread.status)} />
              )}
              {!thread.anonymous&&profile.adult&&["offer","negotiation","contract_received","signed","hired"].includes(thread.status)&&
                <Hiring key={thread.id+":"+thread.status} api={api} id={thread.id} candidate={candidate} en={en} color={color}
                  shareCopy={reference=>shareAgreementCopy(root, token, thread.id, reference)}
                  reload={async()=>{await view(thread,false);identify(await api<Profile>("me/"));}}/>}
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
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  )}
              {!thread.anonymous &&
                thread.answers.map((value, i) => (
                  <View key={i}>
                    {txt(thread.questions?.[i] || t("Antwort", "Answer") + " " + (i + 1), true)}
                    {txt(value)}
                  </View>
                ))}
              {!thread.anonymous &&
                profile.adult &&
                thread.photo &&
                picture(thread.photo, t("Profilfoto", "Profile photo"))}
              {!thread.anonymous && profile.adult && thread.intro && (
                <>
                  {button(t("Vorstellungsvideo", "Introduction video"), () =>
                    setAssetPreview(assetPreview === thread.intro ? "" : thread.intro || ""),
                  )}
                  {assetPreview === thread.intro && (
                    <View style={{ height: 280 }}><VideoPreview id={thread.intro} token={token} /></View>
                  )}
                </>
              )}
              {candidate && profile.adult && active && !thread.anonymous && button(
                thread.intro ? t("Video ersetzen", "Replace video") : t("Vorstellungsvideo teilen", "Share introduction video"),
                () => run(async () => {
                  const videos = (await api<Asset[]>("assets/")).filter(
                    (a) => a.kind === "intro" && a.state === "ready" && a.approved && a.id !== thread.intro,
                  );
                  if (!videos.length) {
                    Alert.alert(t("Kein Video verfügbar", "No video available"),
                      t("Lade ein Vorstellungsvideo in deinem Profil hoch und gib es frei.", "Upload and approve an introduction video in your profile."));
                    return;
                  }
                  const shareVideo = (video: Asset) => confirm(t("Video teilen", "Share video"), thread.company,
                    async () => {
                      await api(`applications/${thread.id}/introduction/`, { asset: video.id, consent: true });
                      setAssetPreview("");
                      await view(thread, false);
                    });
                  if (videos.length === 1) shareVideo(videos[0]);
                  else Alert.alert(t("Video auswählen", "Choose video"), "", [
                    ...videos.slice(0, 3).map((v, index) => ({
                      text: v.created ? stamp(v.created) : t("Video", "Video") + " " + (index + 1),
                      onPress: () => shareVideo(v),
                    })),
                  ]);
                }),
              )}
              {candidate &&
                [...thread.documents, thread.photo, thread.intro].filter(
                  (asset): asset is string => !!asset,
                ).map((asset) => (
                  <View key={asset}>
                    {button(
                      t(
                        "Dateifreigabe widerrufen",
                        "Revoke attachment access",
                      ) +
                        " · " +
                        (asset===thread.photo?t("Foto","Photo"):asset===thread.intro?"Video":"PDF "+(thread.documents.indexOf(asset)+1)),
                      () =>
                        confirm(
                          t("Widerrufen", "Revoke"),
                          thread.company,
                          async () => {
                            await api(
                              "applications/" + thread.id + "/revoke/",
                              { asset },
                            );
                            await list();
                          },
                        ),
                    )}
                  </View>
                ))}
              {candidate && profile.adult && !sandbox && !thread.anonymous
                && !["withdrawn", "closed", "rejected"].includes(thread.status)
                && <AtsConsent key={thread.id} application={thread.id} api={api} en={en} run={run} />}
              {candidate && profile.adult && !thread.anonymous && ["hired","closed","rejected"].includes(thread.status) && <>
                {txt(t("Bewertung abgeben","Submit review"),true)}
                {field(t("Bewertung (1–5)","Rating (1–5)"),reviewScore,setReviewScore,1)}
                {field(t("Erfahrung","Experience"),reviewBody,setReviewBody,800)}
                {row(...(thread.status==="hired"?["process","employee"]:["process"]).map(kind=>button(kind==="employee"?t("Mitarbeit bewerten","Review employment"):t("Bewerbungsprozess bewerten","Review application process"),()=>confirm(t("Bewertung senden","Submit review"),t("Die Bewertung wird vor Veröffentlichung geprüft.","Review is moderated before publication."),async()=>{
                  await api("network/",{action:"review",application:thread.id,kind,score:Number(reviewScore),body:reviewBody.trim(),consent:true});
                  setReviewBody("");setReviewScore("5");Alert.alert(t("Zur Prüfung gesendet","Submitted for moderation"));
                }))))}
              </>}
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
              <Modal visible={chatting} animationType="none" onRequestClose={()=>showChat(false)}>
              <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
              <KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
              <View style={{flexDirection:"row",alignItems:"center",padding:10,gap:12,backgroundColor:colors.panel}}>
                <Pressable accessibilityRole="button" accessibilityLabel={t("Zurück","Back")} style={{padding:12}} onPress={()=>showChat(false)}><Feather name="arrow-left" size={22} color={color}/></Pressable>
                <View style={{flex:1}}>{txt(candidate?thread.company:thread.profile.profession||t("Bewerberprofil","Applicant"),true)}<Text numberOfLines={1} style={{color:colors.muted}}>{thread.job} · {status(thread.status)}</Text></View>
              </View>
              <ScrollView ref={chatLog} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:14,gap:8}} maintainVisibleContentPosition={{minIndexForVisible:0}}
              onScroll={({nativeEvent:e})=>{pinned.current=e.contentSize.height-e.contentOffset.y-e.layoutMeasurement.height<80}} scrollEventThrottle={100}
              onContentSizeChange={()=>{if(pinned.current)chatLog.current?.scrollToEnd({animated:false})}}>
              {thread.status==="match" && <View style={[card,{gap:8}]}>
                {txt(t("Es ist ein Match!", "It's a match!"),true)}
                {txt(thread.job)}
                {candidate && thread.anonymous && button(t("Profil freigeben und chatten","Share profile and chat"),()=>transition("reveal"))}
              </View>}
              {!end&&messages.length>=40&&button(t("Ältere Nachrichten","Older messages"),()=>run(async()=>{
                const before=messages[0].id
                const rows=await api<Message[]>("applications/"+thread.id+"/messages/?limit=40&before="+before)
                pinned.current=false;read([...rows,...messages]);setEnd(rows.length<40)
              }))}
              {end&&thread.history.map((h,i)=><Text key={"h"+i} style={{textAlign:"center",fontSize:13,color:colors.muted}}>{status(h.status)} · {stamp(h.at)}</Text>)}
              {!messages.length&&txt(t("Noch keine Nachrichten","No messages yet"))}
              {messages.map((m,index,items) => (
                <React.Fragment key={m.id}>
                {(!index||new Date(items[index-1].created).toDateString()!==new Date(m.created).toDateString())&&<Text style={{color:colors.muted,textAlign:"center"}}>{new Date(m.created).toLocaleDateString(en?"en-GB":"de-DE",{dateStyle:"medium"})}</Text>}
                <View
                  key={m.id}
                  style={{
                    padding: 14,
                    backgroundColor: m.mine ? colors.soft : colors.panel,
                    alignSelf: m.mine ? "flex-end" : "flex-start",
                    maxWidth: "86%",
                    gap: 8,
                    borderRadius: 18,
                  }}
                >
                  {txt(
                    (m.mine ? t("Ich", "Me") : t("Gegenüber", "Partner")) +
                      " · " +
                      new Date(m.created).toLocaleTimeString(en?"en-GB":"de-DE",{timeStyle:"short"}) +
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
                          m.can_accept &&
                            !m.accepted &&
                            button(t("Bestätigen", "Accept"), () =>
                              run(() => post({ accept: m.id })),
                            ),
                          m.can_cancel && button(t("Absagen", "Cancel meeting"), () =>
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
              </React.Fragment>))}
              </ScrollView>
              {active&&!thread.anonymous?<View style={{flexDirection:"row",alignItems:"center",padding:8,gap:6}}>
               <Input multiline style={{flex:1,minHeight:48,maxHeight:120}} editable={!busy} maxLength={2000} accessibilityLabel={t("Nachricht","Message")} placeholder={t("Nachricht","Message")} value={chatText} onChangeText={text=>{chatKey.current="";compose(text)}}/>
               <Button variant="primary" label={t("Senden","Send")} disabled={busy||!chatText.trim()} action={()=>run(async()=>{
                  chatKey.current ||= randomUUID()
                  await api("applications/"+thread.id+"/messages/",{kind:"chat",text:chatText,request_id:chatKey.current})
                  compose("");chatKey.current="";pinned.current=true;await view(thread,false)
               })}/>
              </View>:txt(thread.anonymous?t("Profilfreigabe erforderlich","Profile sharing required"):t("Chat geschlossen","Chat closed"))}
              </KeyboardAvoidingView></SafeAreaView></Modal>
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
                        <InterviewTime en={en} when={when} date={date}/>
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
    <Theme.Provider value={colors}>
    <SafeAreaView style={{flex:1,backgroundColor:colors.bg}}>
      <StatusBar backgroundColor={colors.bg} barStyle={dark?"light-content":"dark-content"}/>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.top}>
          <View style={styles.wordmark}>
            <Feather name="play-circle" size={23} color={dark?lime:colors.accent} />
            <Text style={[styles.logo,{color}]}>videojob</Text>
          </View>
          <Pressable accessibilityRole="button" style={styles.tool} onPress={()=>{
            lang(!en);
            void SecureStore.setItemAsync("language",en?"de":"en").catch(()=>Alert.alert(t("Gerätespeicher prüfen","Check device storage")));
          }}>
            <Text style={{color,fontWeight:"700"}}>{en?"DE":"EN"}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={dark?t("Hell","Light"):t("Dunkel","Dark")}
            onPress={()=>theme(!dark)} style={styles.tool}>
            <Feather name={dark?"sun":"moon"} size={20} color={color}/>
          </Pressable>
        </View>
        {busy && <ActivityIndicator style={styles.busy} color={dark?lime:colors.accent}/>}
        {!profile ? (
          <ScrollView
            contentContainerStyle={[styles.form,{justifyContent:"center"}]}
            keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled"
          >
            {sandbox ? (
              <>
                <Text style={[styles.intro,{color}]}>{t("Dein Job.\nIn Bewegung.","Your job.\nIn motion.")}</Text>
                <Text style={{color:colors.accent,fontSize:13,fontWeight:"700"}}>{t("TESTBEREICH","SANDBOX")}</Text>
                {txt(
                  t("Nur fiktive Daten verwenden.", "Use fictional data only."),
                )}
                {primary(t("Als Bewerber starten", "Start as candidate"), () =>
                  demo("candidate"),
                )}
                {button(t("Als Arbeitgeber starten", "Start as employer"), () =>
                  demo("employer"),
                )}
              </>
            ) : (
              <>
                {txt(t("Anmelden", "Sign in"), true)}
                <Input
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoComplete="email"
                  placeholder="E-Mail"
                  accessibilityLabel="E-Mail"
                  onChangeText={setEmail}
                />
                <Input
                  secureTextEntry={!visiblePassword}
                  accessibilityLabel={t("Passwort", "Password")}
                  placeholder={t("Passwort", "Password")}
                  onChangeText={setPassword}
                  value={password}
                />
                {button(visiblePassword?t("Ausblenden","Hide password"):t("Passwort anzeigen","Show password"),()=>revealPassword(!visiblePassword))}
                {emailLinks &&
                  row(
                    button(t("Registrierungslink", "Registration link"), () =>
                      requestLink("verify"),
                    ),
                    button(t("Passwort vergessen", "Forgot password"), () =>
                      requestLink("reset"),
                    ),
                  )}
                {primary(t("Weiter", "Continue"), () =>
                  run(async () => {
                    const d = await api<{ token: string }>("auth/login/", {
                      email,
                      password,
                      device: true,
                    });
                    await start(d.token);
                  }),
                )}
                <ProviderLogin api={api} en={en} onLogin={start} run={run} />
                {legalLinks()}
              </>
            )}
          </ScrollView>
        ) : (
          <>
            {page === "feed" ? (
              <>
                {job ? (
                  <View style={styles.clip} {...pan.panHandlers}>
                    {clipQueue(items, index).map(({ job, id, active }) => (
                      <Clip vacancy={candidate ? job : undefined} key={job}
                        id={id} token={token} active={active} menu={menu} en={en}/>
                    ))}
                    <Text style={styles.counter}>{index+1} / {items.length}{more?"+":""}</Text>
                    <View style={styles.caption}>
                      <ScrollView style={{flexGrow:0,flexShrink:1}} contentContainerStyle={styles.metadata}>
                        <Text style={styles.company}>
                          {job.sponsored&&t("Anzeige · ","Sponsored · ")}{job.organization.name}
                        </Text>
                        <Pressable accessibilityRole="button" style={{minHeight:44,justifyContent:"center"}}
                          onPress={()=>{
                            if (!lock.current) {
                              selectVideo(0);setReason("");setFolder(job.folder||"");go("details");
                            }
                          }}>
                          <Text numberOfLines={2} style={styles.title}>{job.title} ›</Text>
                        </Pressable>
                        <Text style={styles.label}>
                          {job.city}{job.salary ? " · "+job.salary.toLocaleString(en?"en-GB":"de-DE")+" "+job.currency+
                            " / "+(({year:t("Jahr","year"),month:t("Monat","month"),hour:t("Stunde","hour")} as Record<string,string>)[job.period] || job.period) : ""}
                        </Text>
                        {height>=720 && <Text numberOfLines={2} style={styles.excerpt}>{job.description}</Text>}
                      </ScrollView>
                      {candidate ? (
                        <View style={styles.actions}>
                          <View style={{flex:1}}>
                            {primary(instantApplication(profile,job)?t("Direkt senden","Apply instantly"):t("Bewerben","Apply"),()=>act("apply"))}
                          </View>
                          <MediaAction icon="bookmark" selected={job.saved} label={job.saved?t("Entfernen","Unsave"):t("Merken","Save")} action={()=>act("save")}/>
                          <MediaAction icon="heart" selected={job.liked} label={job.liked?t("Gefällt nicht mehr","Unlike"):t("Gefällt mir","Like")} action={()=>act("like")}/>
                          <MediaAction icon={profile.following.includes(job.company)?"user-check":"user-plus"} selected={profile.following.includes(job.company)}
                            label={profile.following.includes(job.company)?t("Entfolgen","Unfollow"):t("Folgen","Follow")} action={()=>act("follow")}/>
                        </View>
                      ) : profile.adult && primary(t("Profile suchen","Find candidates"),()=>run(()=>deck(0)))}
                    </View>
                  </View>
                ) : (
                  <View style={styles.empty}>
                    <Feather name="compass" size={35} color={colors.accent}/>
                    {txt(t("Keine weiteren Treffer","No further results"),true)}
                    {primary(t("Aktualisieren","Refresh"),()=>run(()=>load()))}
                  </View>
                )}
                {job && <View style={styles.steps}>
                  <Button variant="ghost" label={t("Zurück","Back")} action={()=>act("previous")} disabled={!index}/>
                  {candidate && <Button variant="ghost" label={t("Überspringen","Skip")} action={()=>act("skip")}/>}
                  {candidate && <Button variant="ghost" label={t("Kein Interesse","Not interested")} action={()=>act("disinterest")}/>}
                  <Button variant="ghost" label={t("Weiter","Next")} action={()=>act("next")} disabled={!more&&index===items.length-1}/>
                </View>}
              </>
            ) : (
              <ScrollView
                key={page} keyboardDismissMode="on-drag"
                contentContainerStyle={styles.form}
                keyboardShouldPersistTaps="handled"
              >
                {screen()}
                {button(t("Zurück", "Back"), () =>
                  page === "thread" ? run(() => list()) : go("feed"),
                )}
              </ScrollView>
            )}
            <View style={[styles.tabs,{backgroundColor:colors.panel}]}>
              <Tab label={candidate ? "Jobs" : t("Stellen", "Vacancies")} icon={candidate ? "compass" : "briefcase"}
                selected={["feed","details","apply","candidates","vacancies"].includes(page)}
                action={()=>candidate ? run(()=>load()) : go("vacancies")} disabled={busy}/>
              {candidate && <Tab label={t("Suche","Search")} icon="search" selected={page==="search"} disabled={busy}
                action={()=>{const {job: selectedJob,...rest}=filters;edit(rest);go("search");}}/>}
              <Tab label={t("Postfach","Inbox")} accessibilityLabel={t("Bewerbungen","Applications")} icon="inbox"
                selected={page==="inbox"||page==="thread"} action={()=>run(()=>list())} disabled={busy}/>
              {candidate && <Tab label={t("Profil","Profile")} icon="user" selected={page==="profile"} disabled={busy}
                action={()=>{
                  work(profile.profession);
                  locate(profile.city);
                  train(
                    Array.isArray(profile.preferences.skills)
                      ? profile.preferences.skills.join(", ")
                      : "",
                  );
                  setLanguages(
                    Array.isArray(profile.preferences.languages)
                      ? profile.preferences.languages.join(", ")
                      : "",
                  );
                  setAvailability(profile.availability);
                  setWorkPrefs(workPreferences(profile.preferences));
                  setExtraPrefs(extraProfile(profile.preferences)); setEmployment(profile.employment);
                  show(profile.visibility);
                  enableInstant(profile.preferences.instant === true);
                  go("profile");
                }}/>}
              {!candidate && profile.adult && <Tab label={t("Kalender","Calendar")} icon="calendar" selected={page==="calendar"}
                action={()=>run(()=>bookings())} disabled={busy}/>}
              <Tab label={t("Mehr","More")} icon="grid" selected={menu||!["feed","details","apply","candidates","vacancies","search","inbox","thread","profile",...(!candidate?["calendar"]:[])].includes(page)}
                action={()=>{Keyboard.dismiss();setMenu(true);}}/>
            </View>
            <Modal visible={menu} transparent animationType="slide" onRequestClose={()=>setMenu(false)}>
              <View style={styles.backdrop}>
                <Pressable style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={t("Schließen","Close")} onPress={()=>setMenu(false)}/>
                <SafeAreaView edges={["bottom","left","right"]} style={[styles.sheet,{backgroundColor:colors.panel}]}>
                  <View style={styles.sheetTitle}>
                    {txt(t("Mehr","More"),true)}
                    <Pressable accessibilityRole="button" accessibilityLabel={t("Schließen","Close")} style={styles.tool} onPress={()=>setMenu(false)}>
                      <Feather name="x" size={22} color={color}/>
                    </Pressable>
                  </View>
                  <ScrollView contentContainerStyle={{paddingBottom:16}}>
                    {candidate && profile.adult && option("file-text",t("Lebensläufe","CVs"),()=>run(()=>resumeView()))}
                    {profile.adult && !sandbox && option("cpu",t("KI-Assistent","AI assistant"),()=>go("assistant"))}
                    {profile.adult && option("folder",candidate?t("Dateien","Documents"):t("Jobvideos","Job videos"),()=>run(ownDocuments))}
                    {candidate && option("shield",t("Datenschutz","Privacy"),()=>run(()=>privacyView()))}
                    {profile.adult&&!sandbox&&option("credit-card",t("Abos und Rechnungen","Plans and invoices"),()=>go("billing"))}
                    {profile.adult&&option("users","Community",()=>go("community"))}
                    {candidate&&option("bell",t("Mitteilungen","Notifications"),()=>go("alerts"))}
                    {candidate&&profile.adult&&option("calendar",t("Kalender","Calendar"),()=>run(()=>bookings()))}
                    {option("help-circle","Support",()=>run(async()=>{
                      setTickets([]);setTicketSubject("");setTicketBody("");
                      setTickets(await api<SupportTicket[]>("support/"));go("support");
                    }))}
                    {option("info",t("Rechtliche Informationen","Legal information"),()=>run(async()=>{
                      const result = await api<{policy?: {version: string}}>("identity/options/");
                      setLegalPolicy(result.policy);
                      go("legal");
                    }))}
                    {!sandbox&&option("trash-2",t("Konto löschen","Delete account"),()=>go("erase"),true)}
                    {sandbox&&option("repeat",candidate?t("Arbeitgeber","Employer"):t("Bewerber","Candidate"),()=>demo(candidate?"employer":"candidate"))}
                    {option("log-out",t("Abmelden","Sign out"),()=>run(async()=>{
                      try { await api("me/",{}); }
                      finally { clear();await SecureStore.deleteItemAsync("session"); }
                    }),true)}
                  </ScrollView>
                </SafeAreaView>
              </View>
            </Modal>
          </>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
    </Theme.Provider>
  );
}
const styles = StyleSheet.create({
  top:{flexDirection:"row",alignItems:"center",paddingHorizontal:14,paddingVertical:4},
  wordmark:{flexDirection:"row",alignItems:"center",gap:6,flex:1},
  logo:{fontSize:22,fontWeight:"900",letterSpacing:-1.1,flexShrink:1},
  tool:{width:46,minHeight:46,justifyContent:"center",alignItems:"center"},
  busy:{position:"absolute",top:16,alignSelf:"center",zIndex:2},
  intro:{fontSize:36,fontWeight:"800",letterSpacing:-1.5},
  row:{flexDirection:"row",flexWrap:"wrap",gap:8},
  form:{flexGrow:1,gap:16,padding:20,width:"100%",maxWidth:680,alignSelf:"center"},
  tabs:{flexDirection:"row",gap:3,paddingHorizontal:5,paddingVertical:5,borderRadius:18},
  backdrop:{flex:1,justifyContent:"flex-end",backgroundColor:"#0407119c"},
  sheet:{maxHeight:"86%",borderTopLeftRadius:26,borderTopRightRadius:26,paddingHorizontal:14},
  sheetTitle:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",paddingLeft:14,paddingTop:10},
  empty:{flex:1,alignItems:"center",justifyContent:"center",gap:16,padding:18},
  clip:{flex:1,backgroundColor:"#322953",justifyContent:"flex-end",borderRadius:22,overflow:"hidden",width:"100%",maxWidth:550,alignSelf:"center"},
  counter:{position:"absolute",top:16,left:14,backgroundColor:"#080a12c9",color:"#fff",fontWeight:"700",paddingHorizontal:12,paddingVertical:8,borderRadius:20},
  mediaBar:{position:"absolute",top:9,right:10,flexDirection:"row",gap:6,alignItems:"center"},
  mediaAction:{width:46,height:46,alignItems:"center",justifyContent:"center",borderRadius:23,backgroundColor:"#070a14cd"},
  caption:{backgroundColor:"#0b0e18de",maxHeight:"75%",gap:12,padding:14},
  metadata:{gap:6},
  company:{fontSize:12,letterSpacing:1.2,fontWeight:"700",color:lime,textTransform:"uppercase"},
  title:{fontSize:28,fontWeight:"800",color:"white",letterSpacing:-0.8},
  label:{fontSize:15,color:"white",fontWeight:"500"},
  excerpt:{fontSize:14,lineHeight:20,color:"#d1d6e1"},
  actions:{flexDirection:"row",gap:6,alignItems:"center"},
  steps:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap"},
});

function CalendarSubscription({ api, en, run }: {
  api: import("./core").Api;
  en: boolean;
  run: (fn: () => Promise<void>) => void;
}) {
  const t = (de: string, english: string) => en ? english : de;
  const colors = React.useContext(Theme);
  const [state, set] = useState<{ available: boolean; enabled: boolean; url?: string }>();
  const [open, toggle] = useState(false);
  const path = "calendar/subscription/";

  function create() {
    run(async () => set(await api(path, { consent: true })));
  }
  return <View style={{gap: 8}}>
    <Button label={t("Kalender abonnieren", "Subscribe to calendar")} action={() => {
      if (open) toggle(false);
      else run(async () => { set(await api(path)); toggle(true); });
    }} />
    {open && state?.available && <>
      <Text style={{color: colors.ink}}>{t(
        "Füge die private URL deinem Kalender als Abonnement hinzu. Wer den Link hat, kann Zeitpunkt und Dauer lesen.",
        "Add the private URL to your calendar as a subscription. Anyone with the link can read appointment times and durations.",
      )}</Text>
      <Button label={state.enabled ? t("Link erneuern", "Replace link") : t("Privaten Link erstellen", "Create private link")}
        action={() => state.enabled ? Alert.alert(
          t("Link erneuern", "Replace link"),
          t("Der bisherige Link wird widerrufen.", "The previous link will be revoked."),
          [{text:t("Abbrechen","Cancel"),style:"cancel"},{text:t("Erneuern","Replace"),onPress:create}],
        ) : create()} />
      {!!state.url && <Button label={t("Privaten Link teilen", "Share private link")}
        action={() => run(async () => { await Share.share({ message: state.url! }); })} />}
      {state.enabled && <Button label={t("Link widerrufen", "Revoke link")}
        variant="ghost" action={() => run(async () => set(await api(path, undefined, "DELETE")))} />}
    </>}
  </View>;
}

function AlertsScreen({api,en,color,openApplication,status}:{status:(key:string)=>string;api:import("./core").Api;en:boolean;color:string;openApplication:(id:number)=>void}){
  const t=(de:string,eng:string)=>en?eng:de;
  const [data,set]=useState<AlertFeed>(),[error,fail]=useState(false);
  useEffect(()=>{
    let live=true;
    const refresh=()=>api<AlertFeed>("notifications/?include_visits=1").then(r=>{if(live){set(r);fail(false);}}).catch(()=>{if(live){set(undefined);fail(true);}});
    void refresh();const timer=setInterval(refresh,60000);
    return()=>{live=false;clearInterval(timer);};
  },[]);
  return <View style={{gap:12}}>
    <Text style={{color,fontSize:22,fontWeight:"700"}}>{t("Mitteilungen","Notifications")}</Text>
    {error&&<Text style={{color}}>{t("Mitteilungen nicht verfügbar","Notifications unavailable")}</Text>}
    {data?.visits.map(v=><Text key={"v"+v.id} style={{color}}>{new Date(v.day+"T12:00").toLocaleDateString(en?"en-GB":"de-DE")} · {v.company__name} · {t("Profil angesehen","Profile viewed")}</Text>)}
    {data?.events.map(e=><View key={"e"+e.id}><Button label={(e.unread?t("Neu · ","New · "):"")+new Date(e.created).toLocaleString(en?"en-GB":"de-DE")+" · "+e.application__job__title+" · "+status(e.status)} action={()=>{
      if(e.unread)void api("notifications/",{read:e.id}).catch(()=>fail(true))
      openApplication(e.application_id)
    }}/></View>)}
    {data&&!data.events.length&&!data.visits.length&&<Text style={{color}}>{t("Keine Mitteilungen","No notifications")}</Text>}
  </View>;
}
