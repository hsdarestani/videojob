import { useState } from "react";
import { MapPinned, ArrowUpRight } from "lucide-react";
import type { Job } from "./api";
import styles from "./JobMap.module.css";

type Vacancy = Job & { lat?: number | null; lon?: number | null };

export default function JobMap({
  jobs,
  en,
  open,
}: {
  jobs: Vacancy[];
  en: boolean;
  open: (index: number) => void;
}) {
  const [layer, setLayer] = useState("city");
  const [selected, select] = useState<number>();
  const t = (de: string, eng: string) => (en ? eng : de);
  const points = jobs.flatMap((job, i) =>
    typeof job.lat === "number" && typeof job.lon === "number"
      ? [{ job, i, lat: job.lat, lon: job.lon }]
      : [],
  );
  if (!points.length)
    return (
      <p>
        {t(
          "Keine Standortkoordinaten verfügbar.",
          "No coordinates for these jobs.",
        )}
      </p>
    );
  const active = points.find((p) => p.job.id === selected) ?? points[0];
  const latitudes = points.map((p) => p.lat),
    longitudes = points.map((p) => p.lon);
  const mid = (values: number[]) =>
    (Math.min(...values) + Math.max(...values)) / 2;
  const center = mid(latitudes),
    meridian = mid(longitudes);
  // Local equirectangular projection. No external tile requests or device geolocation.
  const scale = Math.max(0.001, Math.cos((center * Math.PI) / 180));
  const span = Math.max(
    0.04,
    Math.max(...latitudes) - Math.min(...latitudes),
    scale * (Math.max(...longitudes) - Math.min(...longitudes)),
  );
  const label = (job: Job) =>
    layer === "city"
      ? job.city
      : layer === "pay"
        ? job.salary == null
          ? t("Offen", "Undisclosed")
          : new Intl.NumberFormat(en ? "en-GB" : "de-DE", {
              style: "currency",
              currency: job.currency,
              maximumFractionDigits: 0,
            }).format(job.salary) +
            " / " +
            ({
              hour: t("Std.", "hour"),
              month: t("Monat", "month"),
              year: t("Jahr", "year"),
            }[job.period] ?? job.period)
        : job.title;
  const { job } = active;
  return (
    <details className={styles.frame}>
      <summary>
        <MapPinned size={18} /> {t("Stellenkarte", "Job map")} · {points.length}
        /{jobs.length}
      </summary>
      <div className={styles.layers}>
        {[
          ["city", t("Ort", "Location")],
          ["pay", t("Gehalt", "Salary")],
          ["role", t("Beruf", "Role")],
        ].map(([key, title]) => (
          <button
            key={key}
            aria-pressed={key === layer}
            onClick={() => setLayer(key)}
          >
            {title}
          </button>
        ))}
      </div>
      <div className={styles.map}>
        <span aria-hidden="true">↑ N</span>
        {points.map(({ job: j, lat, lon, i }) => (
          <button
            key={j.id}
            aria-label={
              t("Markierung", "Pin") + " " + (i + 1) + " · " + label(j)
            }
            aria-pressed={job.id === j.id}
            style={{
              left: 50 + (74 * (lon - meridian) * scale) / span + "%",
              top: 50 - (74 * (lat - center)) / span + "%",
            }}
            onClick={() => select(j.id)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <label>
        {t("Markierte Stelle", "Selected vacancy")}
        <select value={job.id} onChange={(e) => select(Number(e.target.value))}>
          {points.map(({ job: j, i }) => (
            <option key={j.id} value={j.id}>
              {i + 1} · {label(j)} · {j.organization.name}
            </option>
          ))}
        </select>
      </label>
      <button className="tile" onClick={() => open(active.i)}>
        <span className="monogram" aria-hidden>{job.organization.name.slice(0, 2)}</span>
        <span>
          <strong>{job.title}</strong>
          <br />
          {job.city} · {job.country} · {active.lat.toFixed(2)}°,{" "}
          {active.lon.toFixed(2)}°
        </span>
        <ArrowUpRight />
      </button>
    </details>
  );
}
