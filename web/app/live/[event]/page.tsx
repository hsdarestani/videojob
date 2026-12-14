"use client";

import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "../../api";

type Info = {title: string; host: boolean; ice: RTCIceServer[]};
type Signal = {peer: string; type: "offer" | "answer"; sdp: string};
type Pulse = {peers: string[]; messages: Signal[]};

function gather(connection: RTCPeerConnection) {
  if (connection.iceGatheringState === "complete") return Promise.resolve();
  return new Promise<void>((resolve) => {
    const timer = window.setTimeout(finish, 4500);
    function finish() {
      window.clearTimeout(timer);
      connection.removeEventListener("icegatheringstatechange", change);
      resolve();
    }
    function change() {
      if (connection.iceGatheringState === "complete") finish();
    }
    connection.addEventListener("icegatheringstatechange", change);
  });
}

export default function LiveRoom() {
  const { event } = useParams<{event: string}>();
  const [en, language] = useState(false);
  const [info, setInfo] = useState<Info>();
  const [joined, setJoined] = useState(false);
  const [busy, wait] = useState(false);
  const [peers, setPeers] = useState<string[]>([]);
  const [video, setVideo] = useState(true);
  const [audio, setAudio] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [delayed, setDelayed] = useState(false);
  const [listen, setListen] = useState(false);
  const [error, fail] = useState("");
  const ticket = useRef("");
  const connections = useRef(new Map<string, RTCPeerConnection>());
  const local = useRef<MediaStream | undefined>(undefined);
  const remote = useRef<MediaStream | undefined>(undefined);
  const player = useRef<HTMLVideoElement>(null);
  const generation = useRef(0);
  const poll = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const t = (de: string, english: string) => en ? english : de;
  const base = `programmes/${event}/live/`;

  async function send<T>(action: string, details?: {peer: string; sdp?: string}, keepalive = false) {
    const response = await fetch(`/api/${base}signals/`, {
      method: "POST", cache: "no-store", credentials: "omit", keepalive,
      signal: keepalive ? undefined : AbortSignal.timeout(8000),
      headers: {"Content-Type": "application/json", Authorization: `Live ${ticket.current}`},
      body: JSON.stringify({action, ...details}),
    });
    if (!response.ok) throw new Error(String(response.status));
    return await response.json() as T;
  }

  function stop(notify = true) {
    generation.current++;
    clearTimeout(poll.current);
    if (notify && ticket.current) void send("leave", undefined, true).catch(() => {});
    for (const connection of connections.current.values()) connection.close();
    connections.current.clear();
    local.current?.getTracks().forEach((track) => track.stop());
    local.current = remote.current = undefined;
    if (player.current) player.current.srcObject = null;
    setJoined(false);
    setPlaying(false);
    setDelayed(false);
    setListen(false);
    setPeers([]);
  }

  useEffect(() => {
    const requestedLanguage = new URLSearchParams(location.search).get("lang");
    const english = requestedLanguage ? requestedLanguage === "en" : localStorage.lang === "en";
    language(english);
    document.documentElement.lang = english ? "en" : "de";
    const match = /^#access=([A-Za-z0-9_-]{43})$/.exec(location.hash);
    if (match) ticket.current = match[1];
    if (match) history.replaceState(history.state, "", location.pathname);
    const away = () => stop();
    window.addEventListener("pagehide", away);
    return () => {
      window.removeEventListener("pagehide", away);
      stop(false);
    };
  }, []);

  function makePeer(peer: string, room: Info) {
    const connection = new RTCPeerConnection({iceServers: room.ice});
    connections.current.set(peer, connection);
    if (room.host) {
      for (const track of local.current?.getTracks() ?? []) connection.addTrack(track, local.current!);
    } else {
      connection.ontrack = (item) => {
        remote.current = item.streams[0] ?? new MediaStream([item.track]);
        if (player.current) player.current.srcObject = remote.current;
      };
    }
    connection.onconnectionstatechange = () => {
      if (connection.connectionState === "failed" && connections.current.get(peer) === connection) {
        connections.current.delete(peer);
        connection.close();
        if (!room.host) setPlaying(false);
      }
    };
    return connection;
  }

  async function offer(peer: string, room: Info, version: number) {
    const connection = makePeer(peer, room);
    try {
      await connection.setLocalDescription(await connection.createOffer());
      await gather(connection);
      if (version === generation.current && connections.current.get(peer) === connection && connection.localDescription) {
        await send("offer", {peer, sdp: connection.localDescription.sdp});
      }
    } catch {
      if (connections.current.get(peer) === connection) connections.current.delete(peer);
      connection.close();
    }
  }

  async function receive(message: Signal, room: Info, version: number) {
    const {peer, type, sdp} = message;
    if (room.host && type === "answer") {
      const connection = connections.current.get(peer);
      if (connection?.signalingState === "have-local-offer") await connection.setRemoteDescription({type, sdp});
      return;
    }
    if (room.host || type !== "offer") return;
    connections.current.get(peer)?.close();
    const connection = makePeer(peer, room);
    await connection.setRemoteDescription({type, sdp});
    await connection.setLocalDescription(await connection.createAnswer());
    await gather(connection);
    if (version === generation.current && connections.current.get(peer) === connection && connection.localDescription) {
      await send("answer", {peer, sdp: connection.localDescription.sdp});
    }
  }

  function sync(result: Pulse, room: Info, version: number) {
    setPeers(result.peers);
    for (const [peer, connection] of connections.current) {
      if (!result.peers.includes(peer)) {
        connections.current.delete(peer);
        connection.close();
      }
    }
    if (!room.host && result.peers.length === 0) {
      remote.current = undefined;
      if (player.current) player.current.srcObject = null;
      setPlaying(false);
    }
    if (room.host) {
      for (const peer of result.peers) if (!connections.current.has(peer)) void offer(peer, room, version);
    }
    for (const message of result.messages) {
      void receive(message, room, version).catch(() => {
        const connection = connections.current.get(message.peer);
        connection?.close();
        connections.current.delete(message.peer);
      });
    }
  }

  async function heartbeat(room: Info, version: number) {
    try {
      const result = await send<Pulse>("pulse");
      if (version !== generation.current) return;
      sync(result, room, version);
      poll.current = setTimeout(() => void heartbeat(room, version), 2500);
    } catch {
      if (version !== generation.current) return;
      stop(false);
      fail(t("Verbindung beendet. Öffne den Raum erneut.", "Connection ended. Reopen the room."));
    }
  }

  async function join() {
    wait(true);
    fail("");
    const version = ++generation.current;
    try {
      if (!ticket.current) {
        ticket.current = (await api<{token: string}>(base + "ticket/", {consent: true})).token;
      }
      const room = await send<Info>("inspect");
      if (room.host) {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {width: {ideal: 854}, height: {ideal: 480}, frameRate: {max: 24}},
          audio: {echoCancellation: true},
        });
        if (version !== generation.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        local.current = stream;
        setVideo(true);
        setAudio(true);
      }
      const result = await send<Pulse>("join");
      if (version !== generation.current) return;
      setInfo(room);
      setJoined(true);
      sync(result, room, version);
      poll.current = setTimeout(() => void heartbeat(room, version), 2500);
    } catch (reason) {
      stop(false);
      fail(reason instanceof Error && reason.message === "409"
        ? t("Der Videoraum ist voll.", "The video room is full.")
        : t("Videoraum nicht verfügbar. Prüfe Zeit, Zugang und Gerätefreigaben.", "Video room unavailable. Check the event time, access, and device permissions."));
    } finally {
      wait(false);
    }
  }

  useEffect(() => {
    if (joined && player.current) player.current.srcObject = (info?.host ? local.current : remote.current) ?? null;
  }, [joined, info]);

  useEffect(() => {
    setDelayed(false);
    if (!joined || info?.host || playing || peers.length === 0) return;
    const timer = window.setTimeout(() => setDelayed(true), 18000);
    return () => window.clearTimeout(timer);
  }, [joined, info?.host, playing, peers.length]);

  return <main className="liveRoom card">
    <header>
      <a href="/">{t("Zurück zu VideoJob", "Back to VideoJob")}</a>
      <h1>{info?.title ?? t("Live-Videoraum", "Live video room")}</h1>
    </header>
    {!joined ? <>
      <p>{t("Gastgeber teilen Kamera und Ton. Zuschauer nehmen ohne Kamera und Mikrofon teil.",
        "Hosts share their camera and audio. Viewers join with their camera and microphone off.")}</p>
      <button className="primary" disabled={busy} onClick={() => void join()}>
        {busy ? t("Verbindung wird aufgebaut", "Connecting") : t("Videoraum betreten", "Join video room")}
      </button>
    </> : <>
      <video ref={player} autoPlay playsInline muted={!!info?.host || !listen} controls={!info?.host}
        onPlaying={() => setPlaying(true)}
        aria-label={t("Livevideo", "Live video")} />
      {!info?.host && !playing && <p role="status">{delayed
        ? t("Die Videoverbindung dauert länger. Versuche erneut beizutreten oder nutze die Fragen im Veranstaltungsraum.",
            "The video connection is taking longer. Rejoin or return to the event’s Q&A.")
        : t("Warte auf den Livestream", "Waiting for the live stream")}</p>}
      <div className="row">
        {info?.host && <>
          <button aria-pressed={video} onClick={() => {
            local.current?.getVideoTracks().forEach((track) => {track.enabled = !video;}); setVideo(!video);
          }}>{video ? t("Kamera ausschalten", "Turn camera off") : t("Kamera einschalten", "Turn camera on")}</button>
          <button aria-pressed={audio} onClick={() => {
            local.current?.getAudioTracks().forEach((track) => {track.enabled = !audio;}); setAudio(!audio);
          }}>{audio ? t("Stummschalten", "Mute") : t("Ton einschalten", "Unmute")}</button>
        </>}
        {!info?.host && <button aria-pressed={listen} onClick={() => {
          setListen(!listen);
          if (player.current) {
            player.current.muted = listen;
            void player.current.play().catch(() => {});
          }
        }}>{listen ? t("Ton ausschalten", "Mute audio") : t("Ton einschalten", "Enable audio")}</button>}
        <button onClick={() => stop()}>{t("Raum verlassen", "Leave room")}</button>
      </div>
      {info?.host && <section>
        <h2>{t("Zuschauer", "Viewers")} · {peers.length}</h2>
        {peers.map((peer) => <button key={peer} onClick={() => {
          if (!window.confirm(t("Diesen Zuschauer entfernen?", "Remove this viewer?"))) return;
          void send<Pulse>("ban", {peer}).then((result) => sync(result, info, generation.current)).catch(() => {
            fail(t("Teilnehmer konnte nicht entfernt werden.", "Unable to remove the viewer."));
          });
        }}>{t("Entfernen", "Remove")} · {peer.slice(0, 6)}</button>)}
      </section>}
    </>}
    {error && <p role="alert">{error}</p>}
  </main>;
}
