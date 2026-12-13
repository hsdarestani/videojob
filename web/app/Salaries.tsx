import {useState} from "react";
import {api, Job} from "./api";

type Offer = {company__name:string;city:string;country:string;salary:number};

export function Salaries({job,en}:{job:Job;en:boolean}){
  const [offers,set]=useState<Offer[]>(),[state,change]=useState("idle");
  if (job.salary==null) return null;
  const t=(de:string,eng:string)=>en?eng:de;
  const amount=new Intl.NumberFormat(en?"en-GB":"de-DE",{style:"currency",currency:job.currency,maximumFractionDigits:0});
  const period=({hour:t("Stunde","hour"),month:t("Monat","month"),year:t("Jahr","year")} as Record<string,string>)[job.period];
  async function load(){
    if(state==="loading")return;
    change("loading");
    const {title,currency,period,employment}=job;
    try{
      set(await api<Offer[]>("salary-comparison/?"+new URLSearchParams({title,currency,period,employment,compare:"1"})));
      change("ready");
    }catch{change("error")}
  }
  return <details className="card payOffers" onToggle={e=>{if(e.currentTarget.open)void load()}}>
    <summary>{t("Gehälter vergleichen","Compare advertised pay")}</summary>
    {state==="loading"&&<p role="status">{t("Angebote werden geladen…","Loading offers…")}</p>}
    {state==="error"&&<button onClick={load}>{t("Erneut versuchen","Try again")}</button>}
    {state==="ready"&&offers&&<>
      <p>{t("Gleicher Jobtitel und gleiches Arbeitsmodell. Nur veröffentlichte Bruttogehälter in ","Same job title and employment type. Published gross pay in ")}{job.currency} / {period}</p>
      {!offers.length&&<p role="status">{t("Noch keine vergleichbaren Angebote anderer Firmen.","No comparable offers from other companies yet.")}</p>}
      {offers.map((offer,i)=><div className="payOffer" key={i}>
        <strong>{offer.company__name}</strong>
        <span>{offer.city} · {offer.country}</span>
        <b>{amount.format(offer.salary)} / {period}</b>
      </div>)}
    </>}
  </details>;
}
