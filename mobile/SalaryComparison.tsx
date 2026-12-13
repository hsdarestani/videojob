import { Button } from "./ui";
import React,{useState,useRef} from "react";
import {Text,View} from "react-native";
import {Api,Job,salaryComparisonPath} from "./core";
type Row={company__name:string;city:string;country:string;salary:number;currency:string;period:string};
export function SalaryComparison({api,job,en,color}:{api:Api;job:Job;en:boolean;color:string}){
 const t=(de:string,eng:string)=>en?eng:de;
 const [rows,set]=useState<Row[]>(),[busy,wait]=useState(false),[error,fail]=useState(false);
 const lock=useRef(false);
 const path=salaryComparisonPath(job);
 if(!path)return null;
 return <View style={{gap:8}}>
 <Button disabled={busy} action={async()=>{
  if(lock.current)return;
  if(rows){set(undefined);return;}
  lock.current=true;wait(true);fail(false);
  try{set(await api<Row[]>(path+"&compare=1"));}catch{set(undefined);fail(true);}finally{lock.current=false;wait(false);}
 }} label={rows?t("Vergleich schließen","Close comparison"):t("Vergleichbare Stellengehälter","Comparable advertised salaries")}/>
 {error&&<Text style={{color}}>{t("Vergleich nicht verfügbar","Comparison unavailable")}</Text>}
 {rows&&<Text style={{color}}>{t("Nur veröffentlichte Stellen mit gleicher Berufsbezeichnung, Währung, Abrechnungsperiode und Beschäftigungsart. Keine persönlichen Gehaltsdaten.","Published vacancies with the same title, currency, pay period and employment type only. No personal salary records.")}</Text>}
 {rows?.map((r,i)=><Text key={i} style={{color}}>{r.company__name} · {r.city}, {r.country} · {r.salary.toLocaleString(en?"en-GB":"de-DE")} {r.currency} / {({hour:t("Stunde","hour"),month:t("Monat","month"),year:t("Jahr","year")} as Record<string,string>)[r.period]}</Text>)}
 {rows?.length===0&&<Text style={{color}}>{t("Keine vergleichbaren Angebote","No comparable offers")}</Text>}
 </View>;
}
