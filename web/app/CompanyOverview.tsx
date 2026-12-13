import { useState } from "react";
import { api, Company, Job } from "./api";
import { Clip } from "./video";

type Review = { id: number; kind: string; score: number; body: string };
type Overview = Company & { followers: number; jobs: Job[]; reviews: Review[] };

export function CompanyOverview({ company, en }: { company: number; en: boolean }) {
  const t = (de: string, eng: string) => en ? eng : de;
  const [data, set] = useState<Overview>(), [error, fail] = useState(false), [busy, wait] = useState(false);
  const [selected, select] = useState<{job:number;id:string}>(), [office, setOffice] = useState(""), [reported, setReported] = useState<number[]>([]);
  async function load() {
    select(undefined); setOffice(""); setReported([]);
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
      <label>{t("Standort", "Location")}<select value={office} onChange={e=>{setOffice(e.target.value);select(undefined);}}>
        <option value="">{t("Alle Standorte","All locations")}</option>
        {[...new Set(data.jobs.map(j=>j.city+", "+j.country))].map(o=><option key={o}>{o}</option>)}
      </select></label>
      {data.jobs.filter(j=>!office||j.city+", "+j.country===office).map(job => <section key={job.id}>
        <p>{job.title} · {job.city} · {job.country}</p>
        {job.videos.map((id,i)=><button key={id} onClick={()=>select(selected?.id===id?undefined:{job:job.id,id})}>{t("Video","Video")} {i+1}</button>)}
        {selected?.job===job.id && <div style={{position:"relative",height:280,overflow:"hidden"}}><Clip job={job.id} id={selected.id} en={en} covered={false}/></div>}
      </section>)}
      <h4>{t("Bewertungen","Reviews")}</h4>
      {(data.reviews||[]).map(review=><section key={review.id}>
        <b>{review.kind==="employee"?t("Mitarbeit","Employment"):t("Bewerbungsprozess","Application process")} · {review.score}/5</b>
        <p>{review.body}</p>
        <button disabled={reported.includes(review.id)} onClick={async()=>{try{await api("network/",{action:"flag",id:review.id});setReported(old=>[...old,review.id]);}catch{fail(true);}}}>{reported.includes(review.id)?t("Gemeldet","Reported"):t("Bewertung melden","Report review")}</button>
      </section>)}
    </>}
  </section>;
}
