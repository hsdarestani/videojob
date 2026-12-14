"use client";
import {useEffect,useState} from "react";
import {api} from "./api";

type Offer={product:string;amount:number;days:number;units:number};
type Invoice={id:string;amount:number;created:string;refunded:string|null};
type Purchase={id:string;product:string;remaining:number;active:boolean;expires:string|null;cancelled:string|null;invoices:Invoice[]};
type Ledger={demo:true;catalog:Offer[];jobs:{id:number;title:string}[];purchases:Purchase[]};
const names:Record<string,[string,string]>={boost:["Video-Boost","Video boost"],employer:["Arbeitgeber-Abo","Employer subscription"],posting:["Einzelanzeige","Single job posting"],company:["Premium-Firmenprofil","Premium company profile"],candidate:["Bewerber-Premium","Candidate premium"],ai:["KI-Guthaben","AI credits"]};
const states:Record<string,[string,string]>={pending:["Wartet auf Prüfung","Awaiting review"],approved:["Demo genehmigt","Demo approved"],rejected:["Demo abgelehnt","Demo rejected"],revoked:["Demo widerrufen","Demo revoked"]};
export function DemoCommerce({en,company}:{en:boolean;company?:number}){
 const t=(de:string,eng:string)=>en?eng:de, name=(key:string)=>names[key]?.[en?1:0]||key;
 const path="demo-commerce/"+(company?"?company="+company:"");
 const [data,set]=useState<Ledger>(),[offer,choose]=useState<Offer>(),[job,setJob]=useState(0),[busy,wait]=useState(false),[error,fail]=useState(false),[attempt,saveAttempt]=useState("");
 const money=(n:number)=>new Intl.NumberFormat(en?"en-GB":"de-DE",{style:"currency",currency:"EUR"}).format(n/100);
 async function run(body?:object){
  if(busy)return; wait(true);fail(false);
  try{set(await api<Ledger>(path,body)); if(body){choose(undefined);saveAttempt("");}}catch{fail(true);}finally{wait(false);}
 }
 return <details className="hub" onToggle={e=>{if(e.currentTarget.open&&!data)void run()}}>
 <summary>{t("Demo-Shop & Rechnungen","Demo shop & invoices")}</summary>
 <p role="note"><strong>{t("SIMULATION – kein Echtgeld","SIMULATION — no real money")}</strong><br/>{t("Alle Preise sind Beispiele. Keine Zahlungsdaten, keine echten Premium-Rechte und keine gesponserten Platzierungen.","All prices are examples. No payment details, real premium access or sponsored placement.")}</p>
 <button disabled={busy} onClick={()=>run()}>{t("Aktualisieren","Refresh")}</button>
 {data&&<>
 <div className="stack">{data.catalog.map(o=><button key={o.product} disabled={busy} onClick={()=>{choose(o);saveAttempt(crypto.randomUUID());setJob(data.jobs[0]?.id||0)}}>{name(o.product)} · {money(o.amount)}{o.days>1?t(" / 30 Tage"," / 30 days"):""}</button>)}</div>
 {offer&&<section className="stack"><h3>{t("Demo-Kasse","Demo checkout")}</h3><p>{name(offer.product)} · {money(offer.amount)} · {offer.units} {t("Demo-Einheiten","demo units")}</p>
 {offer.product==="boost"&&<label>{t("Anzeige für Boost-Vorschau","Vacancy for boost preview")}<select value={job} onChange={e=>setJob(Number(e.target.value))}>{data.jobs.map(j=><option key={j.id} value={j.id}>{j.title}</option>)}</select></label>}
 <button disabled={busy||(offer.product==="boost"&&!job)} onClick={()=>run({action:"checkout",product:offer.product,attempt,job:offer.product==="boost"?job:undefined,consent:true})}>{t("Simulierten Kauf bestätigen","Confirm simulated purchase")}</button>
 <button onClick={()=>choose(undefined)}>{t("Abbrechen","Cancel")}</button></section>}
 <h3>{t("Demo-Rechte und Belege","Demo entitlements and receipts")}</h3>
 {!data.purchases.length&&<p>{t("Noch keine Demo-Käufe.","No demo purchases yet.")}</p>}
 {data.purchases.map(p=><section key={p.id} className="stack"><strong>{name(p.product)}</strong><p>{p.active?t("Aktiv · ","Active · "):t("Inaktiv · ","Inactive · ")}{p.remaining} {t("Demo-Einheiten","demo units")}{p.expires?" · "+new Date(p.expires).toLocaleDateString(en?"en-GB":"de-DE"):""}</p>
 {p.product==="boost"&&p.active&&<p>{t("Vorschau: Gesponsert (nur Demo)","Preview: Sponsored (demo only)")}</p>}
 {["employer","company","candidate"].includes(p.product)&&!p.cancelled&&<><button disabled={busy} onClick={()=>run({action:"renew",purchase:p.id,attempt:crypto.randomUUID(),consent:true})}>{t("Demo-Verlängerung um 30 Tage","Simulate renewal for 30 days")}</button><button disabled={busy} onClick={()=>window.confirm(t("Demo-Abo sofort kündigen?","Cancel demo subscription now?"))&&run({action:"cancel",purchase:p.id,consent:true})}>{t("Demo-Abo kündigen","Cancel demo subscription")}</button></>}
 {p.active&&["employer","posting","ai"].includes(p.product)&&<button disabled={busy} onClick={()=>run({action:"use",purchase:p.id,consent:true})}>{t("Eine Demo-Einheit verbrauchen","Use one demo unit")}</button>}
 {p.invoices.map(i=><details key={i.id}><summary>{t("Demo-Rechnung","Demo invoice")} · {money(i.amount)} · {new Date(i.created).toLocaleDateString(en?"en-GB":"de-DE")}</summary><p>{i.id}</p><p>{i.refunded?t("Erstattet (simuliert)","Refunded (simulated)"):t("Bezahlt (simuliert)","Paid (simulated)")}</p><p>{t("Kein steuerlicher Beleg. Keine Zahlung erhalten.","Not a tax invoice. No funds received.")}</p>{!i.refunded&&<button disabled={busy} onClick={()=>window.confirm(t("Demo-Rechnung vollständig erstatten?","Refund this demo invoice in full?"))&&run({action:"refund",purchase:p.id,invoice:i.id,consent:true})}>{t("Demo-Erstattung","Simulate refund")}</button>}</details>)}</section>)}
 </>}
 {error&&<p role="alert">{t("Vorgang nicht verfügbar. Bitte aktualisieren.","Action unavailable. Please refresh.")}</p>}
 </details>
}
export function DemoIdentity({en}:{en:boolean}){
 const t=(de:string,eng:string)=>en?eng:de;
 const [data,set]=useState<{state:string|null}>(),[scenario,choose]=useState("match"),[busy,wait]=useState(false),[error,fail]=useState(false);
 async function run(body?:object){if(busy)return;wait(true);fail(false);try{set(await api("demo-identity/",body))}catch{fail(true)}finally{wait(false)}}
 return <details className="hub" onToggle={e=>{if(e.currentTarget.open&&!data)void run()}}><summary>{t("Demo-Identitätsprüfung","Demo identity review")}</summary>
 <p><strong>{t("Nur Simulation – keine echte Verifizierung","Simulation only — not actual verification")}</strong> {t("Keine Ausweisdokumente oder personenbezogenen Daten eingeben.","Do not provide identity documents or personal information.")}</p>
 <button disabled={busy} onClick={()=>run()}>{t("Status aktualisieren","Refresh status")}</button>
 {data&&<><p role="status">{data.state?states[data.state]?.[en?1:0]:t("Nicht eingereicht","Not submitted")}</p>
 {(!data.state||["revoked","rejected"].includes(data.state))?<><label>{t("Synthetischer Testfall","Synthetic test case")}<select value={scenario} onChange={e=>choose(e.target.value)}><option value="match">{t("Übereinstimmung","Match")}</option><option value="mismatch">{t("Keine Übereinstimmung","Mismatch")}</option></select></label><button disabled={busy} onClick={()=>run({action:"submit",scenario,consent:true})}>{t("Demo zur Prüfung einreichen","Submit demo for review")}</button></>:<button disabled={busy} onClick={()=>run({action:"withdraw",consent:true})}>{t("Demo widerrufen","Revoke demo")}</button>}</>}
 {error&&<p role="alert">{t("Anfrage fehlgeschlagen.","Request failed.")}</p>}</details>
}
