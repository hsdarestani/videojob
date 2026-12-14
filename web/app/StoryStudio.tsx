import { useEffect, useState } from "react";
import { api } from "./api";

export function StoryStudio({ en, storyboard, refresh }: {
  en: boolean; storyboard: string; refresh: () => Promise<void>;
}) {
  const t = (de: string, english: string) => en ? english : de;
  const [images, pick] = useState<File[]>([]);
  const [captions, write] = useState<string[]>([]);
  const [urls, setUrls] = useState<string[]>([]);
  const [template, style] = useState("night");
  const [seconds, time] = useState(3);
  const [fill, crop] = useState(false);
  const [stage, show] = useState(0);
  const [playing, play] = useState(false);
  const [reviewed, review] = useState(false);
  const [licensed, license] = useState(false);
  const [busy, wait] = useState(false);
  const [notice, tell] = useState("");

  function invalidate() {
    show(0); play(false); review(false); license(false);
  }
  useEffect(() => {
    const objectUrls = images.map((file) => URL.createObjectURL(file));
    setUrls(objectUrls);
    return () => objectUrls.forEach((url) => URL.revokeObjectURL(url));
  }, [images]);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (stage + 1 < images.length) show(stage + 1);
      else { play(false); review(true); }
    }, seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [playing, stage, images.length, seconds]);

  function reorder(index: number, target: number) {
    const files = [...images];
    const text = [...captions];
    [files[index],files[target]] = [files[target],files[index]];
    [text[index],text[target]] = [text[target],text[index]];
    pick(files); write(text); invalidate();
  }

  async function save() {
    if (busy || !licensed || !reviewed || images.length < 2 || !captions.some((caption) => caption.trim())) return;
    wait(true); tell("");
    try {
      const body = new FormData();
      images.forEach((image) => body.append("images", image));
      body.append("recipe", JSON.stringify({template, seconds, framing: fill ? "fill" : "fit",
        captions: captions.map((value) => value.trim()), licensed, reviewed}));
      await api("assets/slideshow/", body);
      invalidate();
      tell(t("Video wird erstellt. Gib die fertige Datei separat frei.", "Video is processing. Approve the finished file separately."));
      await refresh().catch(() => {});
    } catch { tell(t("Upload fehlgeschlagen. Prüfe Dateiformate und Speicherplatz.", "Upload failed. Check image formats and your storage limit.")); }
    finally { wait(false); }
  }

  return <details className="card">
    <summary>{t("Video aus Fotos und Text", "Video from photos and text")}</summary>
    <fieldset className="stack" disabled={busy}>
      <label>{t("2–6 JPEG- oder PNG-Fotos, je bis 4 MiB", "2–6 JPEG or PNG photos, up to 4 MiB each")}
        <input type="file" multiple accept="image/jpeg,image/png,.jpg,.jpeg,.png" onChange={(event) => {
          tell(""); invalidate();
          const files = Array.from(event.target.files ?? []);
          if (files.length < 2 || files.length > 6 || files.some((file) => !file.size || file.size > 4 * 1024 ** 2)) {
            tell(t("Wähle zwei bis sechs Fotos bis 4 MiB.", "Choose two to six photos up to 4 MiB each."));
            pick([]); write([]);
            return;
          }
          pick(files); write(files.map(() => ""));
        }} />
      </label>
      {images.length > 0 && <>
        <div className="storyPreview" data-template={template}>
          <img alt={t("Szenenvorschau", "Scene preview")} src={urls[stage]} style={{objectFit: fill ? "cover" : "contain"}} />
          {captions[stage] && <strong>{captions[stage]}</strong>}
        </div>
        <label>{t("Gestaltung", "Style")}
          <select value={template} onChange={(event) => { style(event.target.value); invalidate(); }}>
            <option value="night">{t("Nacht", "Night")}</option>
            <option value="sun">{t("Sonne", "Sun")}</option>
            <option value="plain">{t("Neutral", "Plain")}</option>
          </select>
        </label>
        <label>{t("Sekunden pro Szene", "Seconds per scene")}
          <select value={seconds} onChange={(event) => { time(Number(event.target.value)); invalidate(); }}>
            {[2,3,4,5,6].map((number) => <option key={number}>{number}</option>)}
          </select>
        </label>
        <label><input type="checkbox" checked={fill} onChange={(event) => {crop(event.target.checked); invalidate();}} />
          {t("Hochformat ausfüllen", "Fill portrait frame")}
        </label>
        {storyboard && <button type="button" onClick={() => {
          const lines = storyboard.split("\n").map((line) => line.replace(/^\s*[-#*\d.)]+\s*/, "").trim()).filter(Boolean);
          write(images.map((_, index) => lines[index]?.slice(0, 23) ?? ""));
          invalidate();
        }}>{t("Titel aus geprüftem Storyboard übernehmen", "Use titles from reviewed storyboard")}</button>}
        {images.map((image, index) => <div key={index} className="stack">
          <label>{t("Titel", "Title")} · {image.name}
            <input maxLength={23} value={captions[index]} onChange={(event) => {
              write(captions.map((value, position) => position === index ? event.target.value : value)); invalidate();
            }} />
          </label>
          <div className="row">
            <button type="button" onClick={() => {play(false); show(index);}}>{t("Szene ansehen", "View scene")}</button>
            {index > 0 && <button type="button" onClick={() => reorder(index, index - 1)}>{t("Nach oben", "Move up")}</button>}
          </div>
        </div>)}
        <button type="button" disabled={playing || !captions.some((value) => value.trim())}
          onClick={() => {invalidate(); play(true);}}>{t("Vorschau vollständig abspielen", "Play full preview")}</button>
        <label>
          <input type="checkbox" disabled={!reviewed} checked={licensed} onChange={(event) => license(event.target.checked)} />
          {t("Ich habe die Nutzungsrechte und genehmige alle Szenen.", "I hold the rights and approve every scene.")}
        </label>
        <button type="button" className="primary" disabled={!reviewed || !licensed} onClick={() => void save()}>
          {t("Video erstellen", "Create video")}
        </button>
      </>}
    </fieldset>
    {notice && <p role="status">{notice}</p>}
  </details>;
}
