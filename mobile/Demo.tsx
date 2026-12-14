import React,{useState,useRef} from "react";
import {Alert,Text,View} from "react-native";
import * as Crypto from "expo-crypto";
import {Api} from "./core";
import {Button} from "./ui";
type Offer={product:string;amount:number;days:number;units:number};
type Invoice={id:string;amount:number;created:string;refunded:string|null};
type Ledger={demo:true;catalog:Offer[];jobs:{id:number;title:string}[];purchases:{id:string;product:string;remaining:number;active:boolean;expires:string|null;cancelled:string|null;invoices:Invoice[]}[]};
const names:Record<string,[string,string]>={boost:["Video-Boost","Video boost"],employer:["Arbeitgeber-Abo","Employer subscription"],posting:["Einzelanzeige","Single job posting"],company:["Premium-Firmenprofil","Premium company profile"],candidate:["Bewerber-Premium","Candidate premium"],ai:["KI-Guthaben","AI credits"]};
const states:Record<string,[string,string]>={pending:["Wartet auf Prüfung","Awaiting review"],approved:["Demo genehmigt","Demo approved"],rejected:["Demo abgelehnt","Demo rejected"],revoked:["Demo widerrufen","Demo revoked"]};
type Props={api:Api;en:boolean;color:string};
export function DemoCommerce({api,en,color,company}:Props&{company?:number}){
 const t=(a:string,b:string)=>en?b:a,name=(k:string)=>names[k]?.[en?1:0]||k;
 const [data,set]=useState<Ledger>(),[offer,choose]=useState<Offer>(),[attempt,saveAttempt]=useState(""),[job,pick]=useState(0),[busy,wait]=useState(false),[error,fail]=useState(false);
 const lock=useRef(false), path="demo-commerce/"+(company?"?company="+company:"");
 const txt=(text:string)=><Text style={{color}}>{text}</Text>,money=(v:number)=>"EUR "+(v/100).toFixed(2);
 const btn=(label:string,action:()=>void,disabled=false)=><Button label={label} action={action} disabled={disabled||busy}/>;
 async function run(body?:object){if(lock.current)return;lock.current=true;wait(true);fail(false);try{set(await api<Ledger>(path,body));if(body){choose(undefined);saveAttempt("")}}catch{fail(true)}finally{lock.current=false;wait(false)}}
 const confirm=(label:string,body:object)=>Alert.alert(label,t("Nur Simulation. Keine echte Zahlung.","Simulation only. No actual payment."),[{text:t("Abbrechen","Cancel"),style:"cancel"},{text:t("Bestätigen","Confirm"),onPress:()=>void run(body)}]);
 return <View style={{gap:8}}>{txt(t("SIMULATION – Demo-Shop & Rechnungen","SIMULATION — Demo shop & invoices"))}{txt(t("Beispielpreise. Keine Zahlungsdaten, echte Premium-Rechte oder gesponserten Platzierungen.","Example prices. No payment details, real premium access or sponsored placement."))}
 {btn(t("Demo-Shop laden / aktualisieren","Load / refresh demo shop"),()=>run())}
 {data?.catalog.map(o=><View key={o.product}>{btn(name(o.product)+" · "+money(o.amount),()=>{choose(o);saveAttempt(Crypto.randomUUID());pick(data.jobs[0]?.id||0)})}</View>)}
 {offer&&<View style={{gap:8}}>{txt(t("Demo-Kasse","Demo checkout")+" · "+name(offer.product)+" · "+money(offer.amount))}
 {offer.product==="boost"&&data?.jobs.map(j=><View key={j.id}>{btn((job===j.id?"✓ ":"")+j.title,()=>pick(j.id))}</View>)}
 {btn(t("Simulierten Kauf bestätigen","Confirm simulated purchase"),()=>confirm(name(offer.product),{action:"checkout",product:offer.product,attempt,job:offer.product==="boost"?job:undefined,consent:true}),offer.product==="boost"&&!job)}
 {btn(t("Abbrechen","Cancel"),()=>choose(undefined))}</View>}
 {data?.purchases.map(p=><View key={p.id} style={{gap:8}}>{txt(name(p.product)+" · "+(p.active?t("Aktiv","Active"):t("Inaktiv","Inactive"))+" · "+p.remaining+" "+t("Demo-Einheiten","demo units")+(p.expires?" · "+new Date(p.expires).toLocaleDateString(en?"en-GB":"de-DE"):""))}
 {p.product==="boost"&&p.active&&txt(t("Vorschau: Gesponsert (nur Demo)","Preview: Sponsored (demo only)"))}
 {["employer","company","candidate"].includes(p.product)&&!p.cancelled&&<>{btn(t("Demo-Verlängerung um 30 Tage","Simulate renewal for 30 days"),()=>confirm(name(p.product),{action:"renew",purchase:p.id,attempt:Crypto.randomUUID(),consent:true}))}{btn(t("Demo-Abo kündigen","Cancel demo subscription"),()=>confirm(name(p.product),{action:"cancel",purchase:p.id,consent:true}))}</>}
 {p.active&&["employer","posting","ai"].includes(p.product)&&btn(t("Eine Demo-Einheit verbrauchen","Use one demo unit"),()=>run({action:"use",purchase:p.id,consent:true}))}
 {p.invoices.map(i=><View key={i.id} style={{gap:4}}>{txt(t("Demo-Rechnung","Demo invoice")+" · "+money(i.amount)+" · "+new Date(i.created).toLocaleDateString(en?"en-GB":"de-DE"))}{txt(i.id)}{txt(i.refunded?t("Erstattet (simuliert)","Refunded (simulated)"):t("Bezahlt (simuliert)","Paid (simulated)"))}{txt(t("Kein steuerlicher Beleg.","Not a tax invoice."))}{!i.refunded&&btn(t("Demo-Erstattung","Simulate refund"),()=>confirm(t("Vollständig erstatten","Full refund"),{action:"refund",purchase:p.id,invoice:i.id,consent:true}))}</View>)}
 </View>)}
 {error&&txt(t("Vorgang nicht verfügbar.","Action unavailable."))}
 </View>
}
export function DemoIdentity({api,en,color}:Props){
 const t=(a:string,b:string)=>en?b:a,[data,set]=useState<{state:string|null}>(),[busy,wait]=useState(false),[error,fail]=useState(false);
 const lock=useRef(false);
 async function run(body?:object){if(lock.current)return;lock.current=true;wait(true);fail(false);try{set(await api("demo-identity/",body))}catch{fail(true)}finally{lock.current=false;wait(false)}}
 const submit=(scenario:string)=>Alert.alert(t("Nur Simulation","Simulation only"),t("Keine echte Identitätsprüfung.","Not actual identity verification."),[{text:t("Abbrechen","Cancel"),style:"cancel"},{text:t("Einreichen","Submit"),onPress:()=>void run({action:"submit",scenario,consent:true})}]);
 return <View style={{gap:8}}><Text style={{color,fontWeight:"700"}}>{t("Demo-Identitätsprüfung","Demo identity review")}</Text><Text style={{color}}>{t("Keine echte Verifizierung. Keine Ausweisdokumente eingeben.","Not actual verification. Do not submit identity documents.")}</Text>
 <Button label={t("Status abrufen","Load status")} action={()=>run()} disabled={busy}/>
 {data&&<><Text style={{color}}>{data.state?states[data.state]?.[en?1:0]:t("Nicht eingereicht","Not submitted")}</Text>{!data.state||["revoked","rejected"].includes(data.state)?<><Button label={t("Demo: Übereinstimmung","Demo: match")} action={()=>submit("match")} disabled={busy}/><Button label={t("Demo: Keine Übereinstimmung","Demo: mismatch")} action={()=>submit("mismatch")} disabled={busy}/></>:<Button label={t("Demo widerrufen","Revoke demo")} action={()=>run({action:"withdraw",consent:true})} disabled={busy}/>}</>}
 {error&&<Text style={{color}}>{t("Anfrage fehlgeschlagen.","Request failed.")}</Text>}</View>
}
