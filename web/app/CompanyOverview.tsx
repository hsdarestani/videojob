import { useState } from "react";
import { api, Company, Job } from "./api";

type Overview = Company & { followers: number; jobs: Job[] };

export function CompanyOverview({ company, en }: { company: number; en: boolean }) {
  const t = (de: string, eng: string) => en ? eng : de;
  const [data, set] = useState<Overview>(), [error, fail] = useState(false), [busy, wait] = useState(false);
  async function load() {
    wait(true);
    fail(false);
    set(undefined);
    try { set(await api<Overview>("companies/" + company + "/")); }
    catch { fail(true); }
    finally { wait(false); }
  }
  return <section className="card">
    <button disabled={busy} onClick={load}>{t("Unternehmensprofil", "Company profile")}</button>
    {error && <p role="alert">{t("Profil nicht verfügbar", "Profile unavailable")}</p>}
    {data && <>
      <h3>{data.name}</h3>
      {data.approved && <p>{t("Verifiziert", "Verified")}</p>}
      <p>{data.followers} {t("Follower", "Followers")}</p>
      <p>{data.description}</p>
      {!!data.locations?.length && <p>{t("Standorte", "Locations")}: {data.locations.join(" · ")}</p>}
      <h4>{t("Aktuelle Stellen", "Current vacancies")}</h4>
      {data.jobs.map(job => <p key={job.id}>{job.title} · {job.city} · {job.country} · {job.videos.length} {t("Videos", "videos")}</p>)}
    </>}
  </section>;
}
