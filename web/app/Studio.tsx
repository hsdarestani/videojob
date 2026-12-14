import { useEffect, useRef, useState } from "react";
import { api } from "./api";

export function Studio({
  en,
  files,
  storyboard,
}: {
  en: boolean;
  files: () => Promise<void>;
  storyboard: string;
}) {
  const t = (de: string, eng: string) => (en ? eng : de);
  const [file, pick] = useState<File>();
  const [url, source] = useState("");
  const [start, from] = useState(0),
    [end, to] = useState(5),
    [duration, limit] = useState(0);
  const [caption, write] = useState(""),
    [template, style] = useState("night");
  const [framing, frame] = useState("fit");
  const [placement, place] = useState("template");
  const [muted, mute] = useState(false);
  const [reviewed, review] = useState(false),
    [licensed, license] = useState(false);
  const [busy, wait] = useState(false),
    [notice, report] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const previewStarted = useRef(false);
  function invalidatePreview() {
    previewStarted.current = false;
    video.current?.pause();
    review(false);
    license(false);
  }
  function finishPreview(element: HTMLVideoElement) {
    if (!previewStarted.current || element.currentTime < end - 0.05) return;
    previewStarted.current = false;
    element.pause();
    review(true);
  }
  const still = file?.type.startsWith("image/");
  const titleAtTop = placement === "top" || (placement === "template" && template === "sun");
  const objectFit = framing === "fill" ? "cover" : "contain";
  const valid =
    !!file &&
    duration > 0 &&
    duration <= 180 &&
    end <= duration &&
    start >= 0 &&
    end - start >= 1 &&
    (!still || (!!caption.trim() && start === 0 && end <= 15));
  useEffect(() => {
    if (!file) return;
    const src = URL.createObjectURL(file);
    source(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  async function save() {
    if (!valid || !licensed || !reviewed || busy) return;
    wait(true);
    try {
      const data = new FormData();
      data.append("file", file);
      data.append("kind", "job");
      data.append(
        "recipe",
        JSON.stringify({
          start,
          end,
          source: still ? "still" : "clip",
          template,
          framing,
          placement,
          muted,
          caption,
          licensed,
          reviewed,
        }),
      );
      await api("assets/", data);
      report(
        t(
          "Kopie eingereiht. Nach der Prüfung aktualisieren und freigeben.",
          "Copy queued. Refresh after processing and approve separately.",
        ),
      );
      review(false);
      license(false);
      try {
        await files();
      } catch {
        report(t("Kopie gespeichert. Bitte Dateiliste aktualisieren.", "Copy saved. Refresh your file list."));
      }
    } catch {
      report(t("Speichern fehlgeschlagen. Bitte erneut versuchen.", "Could not save. Please retry."));
    } finally {
      wait(false);
    }
  }
  return (
    <details className="card">
      <summary>{t("Videostudio", "Video studio")}</summary>
      <p>
        {t(
          "Lokale Vorschau. Die Originaldatei bleibt unverändert.",
          "Local preview. Your original stays unchanged.",
        )}
      </p>
      <fieldset disabled={busy} className="stack" style={{ minWidth: 0 }}>
        <label>
          {t(
            "Video bis 180 s oder Bild bis 4 MiB",
            "Video up to 180 s or image up to 4 MiB",
          )}
          <input
            type="file"
            accept="image/jpeg,image/png,video/mp4,video/webm,video/quicktime,.mov"
            onChange={(e) => {
              const f = e.target.files?.[0];
              source("");
              pick(undefined);
              invalidatePreview();
              from(0);
              report("");
              if (!f) return;
              const image = f.type.startsWith("image/");
              if (f.size > (image ? 4 : 100) * 1024 ** 2) {
                report(t("Datei zu groß", "File too large"));
                return;
              }
              pick(f);
              limit(0);
              to(5);
            }}
          />
        </label>
        {url && (
          <>
            <div
              style={{
                position: "relative",
                background: "black",
                width: "min(100%, 256px)",
                aspectRatio: "9 / 16",
                containerType: "inline-size",
              }}
            >
              {still ? (
                <img
                  alt={t("Vorschau", "Preview")}
                  src={url}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit,
                  }}
                  onLoad={() => limit(15)}
                />
              ) : (
                <video
                  key={url}
                  style={{ width: "100%", height: "100%", objectFit, zIndex: 0 }}
                  ref={video}
                  playsInline
                  muted={muted}
                  src={url}
                  onLoadedMetadata={(e) => {
                    const d = Math.floor(e.currentTarget.duration * 100) / 100;
                    if (!Number.isFinite(d) || d > 180 || d < 1) {
                      report(
                        t(
                          "Video muss 1 bis 180 s lang sein.",
                          "Video must last 1 to 180 seconds.",
                        ),
                      );
                      return;
                    }
                    limit(d);
                    to(d);
                  }}
                  onTimeUpdate={(e) => {
                    if (e.currentTarget.currentTime >= end) finishPreview(e.currentTarget);
                  }}
                  onEnded={(e) => finishPreview(e.currentTarget)}
                />
              )}
              {(template !== "plain" || caption) && (
                <div
                  style={{
                    position: "absolute",
                    zIndex: 1,
                    top: titleAtTop ? "12%" : "76%",
                    width: "100%",
                    height: "9%",
                    background:
                      template === "sun"
                        ? "#f9cb47e6"
                        : template === "night"
                          ? "#0d2151e6"
                          : "#000e",
                    color: template === "sun" ? "black" : "white",
                    textAlign: "center",
                    font: "bold 4.1cqw/16cqw sans-serif",
                    overflow: "hidden",
                    whiteSpace: "nowrap",
                  }}
                >
                  {caption}
                </div>
              )}
            </div>
            {!still && (
              <label>
                {t("Start in Sekunden", "Start in seconds")}
                <input
                  type="number"
                  step=".01"
                  min={0}
                  max={duration - 1}
                  value={start}
                  onChange={(e) => {
                    from(Number(e.target.value));
                    invalidatePreview();
                  }}
                />
              </label>
            )}
            <label>
              {t("Ende in Sekunden", "End in seconds")}
              <input
                type="number"
                step=".01"
                min={start + 1}
                max={duration}
                value={end}
                onChange={(e) => {
                  to(Number(e.target.value));
                  invalidatePreview();
                }}
              />
            </label>
            <label>
              {t("Bildausschnitt", "Framing")}
              <select aria-label={t("Bildausschnitt", "Framing")} value={framing} onChange={(e) => { frame(e.target.value); invalidatePreview(); }}>
                <option value="fit">{t("Ganzes Bild", "Fit entire image")}</option>
                <option value="fill">{t("Hochformat ausfüllen", "Fill portrait frame")}</option>
              </select>
            </label>
            <label>
              {t("Titelposition", "Title placement")}
              <select aria-label={t("Titelposition", "Title placement")} value={placement} onChange={(e) => { place(e.target.value); invalidatePreview(); }}>
                <option value="template">{t("Wie Vorlage", "Match template")}</option>
                <option value="top">{t("Oben", "Top")}</option>
                <option value="bottom">{t("Unten", "Bottom")}</option>
              </select>
            </label>
            {!still && (
              <label>
                <input type="checkbox" checked={muted} onChange={(e) => { mute(e.target.checked); invalidatePreview(); }} />
                {t("Ton entfernen", "Remove audio")}
              </label>
            )}
            <label>
              {t("Vorlage", "Template")}
              <select
                value={template}
                onChange={(e) => {
                  style(e.target.value);
                  invalidatePreview();
                }}
              >
                <option value="night">{t("Nacht", "Night")}</option>
                <option value="sun">{t("Sonne", "Sun")}</option>
                <option value="plain">{t("Neutral", "Plain")}</option>
              </select>
            </label>
            {storyboard && (
              <button
                type="button"
                onClick={() => {
                  write(storyboard.replace(/\s+/g, " ").trim().slice(0, 23));
                  invalidatePreview();
                }}
              >
                {t(
                  "Titel aus geprüftem Storyboard übernehmen",
                  "Use title from reviewed storyboard",
                )}
              </button>
            )}
            <label>
              {t(
                "Titel (bei Bild erforderlich)",
                "Title (required for images)",
              )}
              <input
                maxLength={23}
                value={caption}
                onChange={(e) => {
                  write(e.target.value);
                  invalidatePreview();
                }}
              />
            </label>
            <button
              type="button"
              disabled={!valid}
              onClick={async () => {
                invalidatePreview();
                report("");
                const v = video.current;
                if (v) {
                  v.currentTime = start;
                  previewStarted.current = true;
                  try {
                    await v.play();
                  } catch {
                    previewStarted.current = false;
                    report(t("Video nicht abspielbar", "Cannot play video"));
                  }
                } else if (still) review(true);
              }}
            >
              {t("Vorschau prüfen", "Review preview")}
            </button>
            <label>
              <input
                type="checkbox"
                disabled={!reviewed}
                checked={reviewed && licensed}
                onChange={(e) => license(e.target.checked)}
              />
              {t(
                "Ich habe die Nutzungsrechte und genehmige diese Fassung.",
                "I hold the rights and approve this version.",
              )}
            </label>
            <button
              type="button"
              disabled={!valid || !reviewed || !licensed}
              onClick={save}
            >
              {t("Als Kopie speichern", "Save a copy")}
            </button>
          </>
        )}
      </fieldset>
      <p role="status">{notice}</p>
    </details>
  );
}
