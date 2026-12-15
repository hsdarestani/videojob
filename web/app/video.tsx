import { api } from "./api";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { UserRound, Volume2, VolumeX, Play, Pause, RotateCcw } from "lucide-react";
import type Hls from "hls.js";

type MediaProps = {
  job?: number;
  id: string;
  label?: string;
  active: boolean;
  en: boolean;
  muted: boolean;
  toggle: () => void;
  covered: boolean;
  source?: string;
};
function Stream({ job, id, label, active, en, muted, toggle, covered, source }: MediaProps) {
  const ref = useRef<HTMLVideoElement>(null),
    engine = useRef<Hls | null>(null);
  const [failed, fail] = useState(false),
    [retry, reload] = useState(0),
    [waiting, buffer] = useState(true),
    [playing, play] = useState(false),
    [manual, pause] = useState(false);
  useEffect(()=>{
    const resume=()=>{if(active&&failed&&!document.hidden)reload(v=>v+1)}
    window.addEventListener("online",resume)
    return ()=>window.removeEventListener("online",resume)
  },[active,failed])
  const counted = useRef<number | null>(null);
  useEffect(()=>{
    if(!active || covered || job===undefined)return;
    let seconds=0;
    const timer=window.setInterval(()=>{
      const v=ref.current;
      if(document.hidden||!v||v.paused||v.readyState<3)return;
      seconds++;
      if(seconds===5||seconds===20)void api("jobs/"+job+"/watch/",{video:id,seconds}).catch(()=>{});
    },1000);
    return ()=>window.clearInterval(timer);
  },[active,covered,job,id]);
  const progress = useRef<HTMLDivElement>(null);
  const visible = useRef(active);
  visible.current = active;
  useEffect(() => {
    const video = ref.current!,
      url = source || "/api/assets/" + id + "/index.m3u8";
    let done = false;
    const error = () => {
      if (!done) fail(true);
    };
    fail(false);
    buffer(true);
    if (video.canPlayType("application/vnd.apple.mpegurl")) video.src = url;
    else
      import("hls.js")
        .then(({ default: Hls }) => {
          if (done) return;
          if (!Hls.isSupported()) return error();
          const h = new Hls({
            maxBufferLength: visible.current ? 12 : 2,
            maxMaxBufferLength: visible.current ? 16 : 4,
            backBufferLength: 4,
            capLevelToPlayerSize: true,
          });
          engine.current = h;
          h.on(Hls.Events.ERROR, (_, data) => {
            if (data.fatal) error();
          });
          h.on(Hls.Events.FRAG_BUFFERED, () => {
            if (!visible.current) h.stopLoad();
          });
          h.loadSource(url);
          h.attachMedia(video);
        })
        .catch(error);
    return () => {
      done = true;
      engine.current?.destroy();
      engine.current = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [id, retry, source]);
  useEffect(() => {
    const v = ref.current!,
      h = engine.current;
    if (active && h) {
      h.config.maxBufferLength = 12;
      h.config.maxMaxBufferLength = 16;
      h.startLoad(v.currentTime);
    }
    if (!active) pause(false);
  }, [active]);
  useEffect(() => {
    const v = ref.current!;
    function sync() {
      if (!active || covered || document.hidden || manual || failed) v.pause();
      else v.play().catch(() => {if(!v.paused||document.hidden)return;buffer(false);play(false)});
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      v.pause();
    };
  }, [active, covered, manual, failed, retry]);
  return (
    <>
      <video
        ref={ref}
        hidden={!active}
        playsInline
        loop
        muted={!active || muted}
        preload={active ? "auto" : "metadata"}
        aria-label={label || (en ? "Job video" : "Jobvideo")}
        onPlaying={() => {
          buffer(false);
          play(true);
          if (
            active &&
            !covered &&
            job !== undefined &&
            !document.hidden &&
            counted.current !== job
          ) {
            counted.current = job;
            api("jobs/" + job + "/play/", { video: id }).catch(() => {});
          }
        }}
        onCanPlay={() => buffer(false)}
        onWaiting={() => buffer(true)}
        onPause={() => play(false)}
        onError={() => fail(true)}
        onTimeUpdate={(e) => {
          const v = e.currentTarget;
          if (progress.current && v.duration)
            progress.current.style.transform =
              "scaleX(" + v.currentTime / v.duration + ")";
        }}
      />
      {active && (
        <>
          <div className="progress" aria-hidden>
            <div ref={progress} />
          </div>
          <div className="sound">
            {failed ? (
              <button onClick={() => reload((v) => v + 1)}>
                <RotateCcw />
                {en ? "Retry" : "Erneut versuchen"}
              </button>
            ) : (
              <>
                {waiting && (
                  <span className="buffer" role="status">
                    {en ? "Loading…" : "Lädt…"}
                  </span>
                )}
                <button
                  aria-label={playing ? "Pause" : en ? "Play" : "Abspielen"}
                  onClick={() => {
                    pause(playing);
                    if (!playing) ref.current?.play().catch(() => {});
                  }}
                >
                  {playing ? <Pause /> : <Play />}
                </button>
                <button
                  aria-label={en ? "Sound" : "Ton"}
                  aria-pressed={!muted}
                  onClick={toggle}
                >
                  {muted ? <VolumeX /> : <Volume2 />}
                </button>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}

export const PresentationDemo = createContext(false);

// The presentation seeder uses these fixed IDs for the old title-card clips.
// Never suppress a newly uploaded introduction just because its owner is a demo user.
const presentationTitleCards = new Set([
  "74e0931e-f2cf-5121-bbe1-ea860e81424a",
  "67dee754-4e04-5f8d-ad52-7fb3e31cc49a",
  "a1cf31f9-e54a-5fdf-b5c6-c4f5bc90a337",
  "c083500e-347c-52c4-b668-49b91b5c87b5",
  "a866dd20-c224-5a36-b14d-e95f08803ca2",
  "ae64fbfa-3c0f-5017-8208-3ef2554f3c45",
  "0c1f8e67-b18b-5637-bcf4-5640ad165686",
  "98d96948-2df1-5804-baea-9e78d5874569",
  "8a9e1d07-b0b6-5b3a-8835-4191e49ef681",
  "aae20e7e-a7b3-5709-8c32-334fa801c2f9",
]);

export function IntroductionPreview({ id, en }: { id: string; en: boolean }) {
  const demo = useContext(PresentationDemo);
  if (demo && presentationTitleCards.has(id)) {
    return (
      <div style={{
        display: "flex", alignItems: "center", gap: 14, padding: "18px 20px",
        borderRadius: 16, background: "linear-gradient(115deg,#182339,#263d50)",
        color: "#fff", marginBlock: 12, textAlign: "left",
      }}>
        <UserRound aria-hidden size={30} style={{color:"#a7efdc", flexShrink:0}} />
        <div>
          <strong style={{color:"inherit"}}>{en ? "Candidate profile" : "Bewerberprofil"}</strong>
          <div style={{fontSize:14, color:"#c8d8e6", marginTop:4}}>
            {en ? "Demo · Fictional profile without video" : "Demo · Fiktives Profil ohne Video"}
          </div>
        </div>
      </div>
    );
  }
  return <PrivateVideoPreview id={id} en={en} label={demo ? (en ? "Demo introduction video" : "Demo-Vorstellungsvideo") : (en ? "Introduction video" : "Vorstellungsvideo")} />;
}

export function PrivateVideoPreview({ id, en, label, source }: { id: string; en: boolean; label: string; source?: string }) {
  const [open, show] = useState(false);
  const [muted, mute] = useState(true);
  return (
    <details onToggle={(event) => show(event.currentTarget.open)}>
      <summary>{label}</summary>
      {open && <div className="application-intro">
        <Stream id={id} label={label} en={en} active muted={muted} source={source}
          covered={false} toggle={() => mute(!muted)} />
      </div>}
    </details>
  );
}

export function Clip({
  job,
  id,
  next,
  en,
  covered,
}: {
  job: number;
  id: string;
  next?: string;
  en: boolean;
  covered: boolean;
}) {
  const [muted, mute] = useState(true),
    [preload, allow] = useState(false);
  useEffect(() => {
    const connection = (
      navigator as Navigator & {
        connection?: { saveData: boolean; effectiveType: string };
      }
    ).connection;
    const check = () =>
      allow(
        !document.hidden &&
          !connection?.saveData &&
          !connection?.effectiveType?.includes("2g"),
      );
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);
  return (
    <>
      {[id, ...(preload && next && next !== id ? [next] : [])].map((key) => (
        <Stream
          key={key}
          job={job}
          id={key}
          en={en}
          active={key === id}
          muted={muted}
          toggle={() => mute(!muted)}
          covered={covered}
        />
      ))}
    </>
  );
}

// Browser metadata saves unnecessary uploads. The worker remains authoritative
// for containers that this browser cannot inspect.
export async function checkLocalVideo(file:File,seconds:number,en:boolean){
  const element=document.createElement("video");
  const url=URL.createObjectURL(file);
  try {
    const duration=await new Promise<number>(resolve=>{
      const finish=()=>{clearTimeout(timer);resolve(element.duration)};
      const timer=setTimeout(finish,3500);
      element.onloadedmetadata=element.onerror=finish;
      element.preload="metadata";
      element.src=url;
    });
    if(Number.isFinite(duration)&&duration>seconds)
      throw Error(en?"Trim your video to "+seconds+" seconds or less.":"Kürze dein Video auf höchstens "+seconds+" Sekunden.");
  } finally {
    element.onloadedmetadata=element.onerror=null;
    element.removeAttribute("src");
    element.load();
    URL.revokeObjectURL(url);
  }
}
