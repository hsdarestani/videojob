import React,{useState,useRef} from "react";
import {Alert,Text,View} from "react-native";
import {Api,Company} from "./core";
import {Button,Field} from "./ui";
type Member={id:number;user__email:string;offices:string[]|null};
type Team={members:Member[];pending:{id:number;created:string}[];token?:string};
export function Offices({api,en,color,company}:{api:Api;en:boolean;color:string;company?:Company}){
 const t=(a:string,b:string)=>en?b:a,[data,set]=useState<Team>(),[scope,setScope]=useState<string[]|null>(null),[member,pick]=useState<number>(),[email,write]=useState(""),[token,code]=useState(""),[busy,wait]=useState(false),[notice,tell]=useState("");
 const lock=useRef(false),txt=(v:string)=><Text style={{color}}>{v}</Text>,btn=(label:string,action:()=>void,disabled=false)=><Button label={label} action={action} disabled={busy||disabled}/>;
 async function change(body?:object){if(lock.current)return;lock.current=true;wait(true);tell("");try{if(!company){await api("team/",{action:"join",token:token.trim()});tell(t("Einladung angenommen","Invitation accepted"));code("");}else set(await api<Team>(body?"team/":"team/?company="+company.id,body&&{company:company.id,...body}));}catch{tell(t("Anfrage fehlgeschlagen.","Request failed."))}finally{lock.current=false;wait(false)}}
 if(!company)return <View style={{gap:8}}>{txt(t("Team beitreten","Join a team"))}<Field label={t("Einladungscode","Invitation code")} value={token} onChangeText={code} maxLength={100}/>{btn(t("Beitreten","Join"),()=>change(),!token.trim())}{txt(notice)}</View>;
 return <View style={{gap:8}}>{txt(t("Team & Standortrechte","Team & office permissions")+" · "+company.name)}{btn(t("Team laden","Load team"),()=>change())}
 {data&&<>{data.members.map(m=><View key={m.id}>{txt(m.user__email+" · "+(m.offices===null?t("Alle Standorte","All offices"):m.offices.join(", ")||t("Kein Zugang","No access")))}{btn(t("Berechtigung bearbeiten","Edit access"),()=>{pick(m.id);setScope(m.offices)})}{btn(t("Zugang entfernen","Remove access"),()=>Alert.alert(t("Zugang entfernen?","Remove access?"),m.user__email,[{text:t("Abbrechen","Cancel"),style:"cancel"},{text:t("Entfernen","Remove"),onPress:()=>change({action:"remove",id:m.id})}]))}</View>)}
 {btn(t("Neue Einladung","New invitation"),()=>{pick(undefined);setScope(null)})}
 {member===undefined&&<Field label={t("E-Mail","Email")} value={email} onChangeText={write} maxLength={150}/>}
 {btn((scope===null?"✓ ":"")+t("Alle Standorte","All offices"),()=>setScope(null))}
 {btn((scope!==null?"✓ ":"")+t("Ausgewählte Standorte","Selected offices"),()=>setScope(scope||[]))}
 {scope!==null&&company.locations.map(c=><View key={c}>{btn((scope.includes(c)?"✓ ":"")+c,()=>setScope(scope.includes(c)?scope.filter(v=>v!==c):[...scope,c]))}</View>)}
 {btn(member?t("Berechtigung speichern","Save access"):t("Einladung erstellen","Create invitation"),()=>change(member?{action:"scope",id:member,offices:scope}:{action:"invite",email:email.trim(),offices:scope}),!member&&!email.trim())}
 {data.token&&txt(t("Code vertraulich teilen (24 Stunden): ","Share privately (24 hours): ")+data.token)}
 {data.pending.map(p=><View key={p.id}>{btn(t("Einladung zurückziehen","Cancel invitation")+" #"+p.id,()=>change({action:"cancel",id:p.id}))}</View>)}</>}
 {txt(notice)}</View>
}
