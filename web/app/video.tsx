import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Play, Pause } from "lucide-react";
export function Clip({ id, en }: { id: string; en: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true),
    [playing, setPlaying] = useState(false);
  useEffect(() => {
    const v = ref.current!,
      url = "/api/assets/" + id + "/index.m3u8";
    let done = false,
      cleanup = () => {};
    if (v.canPlayType("application/vnd.apple.mpegurl")) v.src = url;
    else
      import("hls.js").then(({ default: Hls }) => {
        if (done || !Hls.isSupported()) return;
        const h = new Hls({ maxBufferLength: 12 });
        h.loadSource(url);
        h.attachMedia(v);
        cleanup = () => h.destroy();
      });
    const pause = () => {
      if (document.hidden) v.pause();
    };
    document.addEventListener("visibilitychange", pause);
    return () => {
      done = true;
      cleanup();
      document.removeEventListener("visibilitychange", pause);
    };
  }, [id]);
  return (
    <>
      <video
        ref={ref}
        autoPlay
        playsInline
        loop
        muted={muted}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <div className="sound">
        <button
          aria-label={en ? "Playback" : "Wiedergabe"}
          onClick={() => (playing ? ref.current?.pause() : ref.current?.play())}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <button
          aria-label={en ? "Sound" : "Ton"}
          onClick={() => setMuted(!muted)}
        >
          {muted ? <VolumeX /> : <Volume2 />}
        </button>
      </div>
    </>
  );
}
