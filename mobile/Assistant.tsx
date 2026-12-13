import React, { useEffect, useRef, useState } from "react";
import { View, Text, TextInput, Pressable, Switch } from "react-native";
import { Api, Job, Profile, Company, AIOptions, AIDraft, aiRequest, aiDraftText, aiTarget, aiStaff } from "./core";

type Props={api:Api;profile:Profile;jobs:Job[];en:boolean;color:string;onApplication:(job:number,text:string)=>Promise<void>;onResume:()=>void};
type Attempt={id:string;purpose:string;created:string;state:string;vendor:string;model:string;input_tokens?:number;output_tokens?:number};
export function Assistant({api,profile,jobs,en,color,onApplication,onResume}:Props) {
  const t=(de:string,eng:string)=>en?eng:de;
  const labels:Record<string,string>={
    career:t("Berufsberatung","Career advice"),alternatives:t("Neue Berufswege","Alternative careers"),
    interview:t("Vorstellungsgespräch üben","Interview coaching"),cv:t("Lebenslauf entwerfen","Draft a CV"),
    parse:t("Angaben aus Lebenslauf erkennen","Extract CV details"),variant:t("Lebenslauf anpassen","Adapt CV"),
    application:t("Bewerbungsnachricht","Application note"),fit:t("Abgleich mit der Stelle","Job fit"),
    vacancy:t("Stellenbeschreibung","Job description"),storyboard:t("Video-Szenenplanung","Video storyboard"),
    fraud:t("Betrugshinweise","Vacancy fraud indicators"),moderation:t("Stelle prüfen","Review vacancy safety")
  };
  const names={skills:t("Kenntnisse","Skills"),languages:t("Sprachen","Languages"),education:t("Bildung","Education"),training:t("Ausbildung","Training"),current:t("Aktuelle Tätigkeit","Current role")};
  const [config,configure]=useState<AIOptions>(),[companies,setCompanies]=useState<Company[]>([]);
  const [purpose,choose]=useState(""),[job,setJob]=useState(0),[company,setCompany]=useState(0);
  const [excerpt,edit]=useState(""),[consent,agree]=useState(false),[draft,setDraft]=useState<AIDraft>();
  const [original,init]=useState(""),[text,revise]=useState(""),[approved,mark]=useState(false);
  const [title,setTitle]=useState(""),[saved,setSaved]=useState(false),[daily,setDaily]=useState("0");
  const [history,setHistory]=useState<Attempt[]>(),[notice,tell]=useState(""),[busy,wait]=useState(false);
  const locked=useRef(false),live=useRef(true);
  useEffect(()=>{
    live.current=true;
    (async()=>{
      try{
        const opts=await api<AIOptions>("ai/options/");
        if(!live.current)return;
        configure(opts);choose(opts.purposes?.[0]||"");setDaily(String(opts.applications_per_day??0));
        if(opts.enabled&&profile.role==="employer"){
          const rows=await api<Company[]>("companies/");
          if(live.current)setCompanies(rows.filter(c=>c.approved));
        }
      }catch{if(live.current)tell(t("KI nicht verfügbar","AI unavailable"));}
    })();
    return()=>{live.current=false;};
  },[]);
  const txt=(value:string,bold=false)=><Text style={{color,fontSize:bold?19:16,fontWeight:bold?"700":"400"}}>{value}</Text>;
  const btn=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={busy||disabled} onPress={action} style={{padding:12,borderRadius:12,backgroundColor:"#d8e6ff",opacity:busy||disabled?0.5:1}}><Text style={{color:"#101117",fontWeight:"700"}}>{label}</Text></Pressable>;
  const field=(label:string,value:string,setter:(v:string)=>void,maxLength:number,multiline=false,editable=true)=><View style={{gap:4}}>{txt(label)}<TextInput accessibilityLabel={label} value={value} onChangeText={setter} maxLength={maxLength} multiline={multiline} editable={!busy&&editable} style={{backgroundColor:"white",color:"#101117",padding:12,borderRadius:12,minHeight:multiline?100:44}}/></View>;
  async function run(fn:()=>Promise<void>){
    if(locked.current)return;locked.current=true;wait(true);tell("");
    try{await fn();}catch{if(live.current)tell(t("Nicht verfügbar. Prüfe Eingaben, Berechtigungen und Limit.","Unavailable. Check input, permissions and limit."));}
    finally{locked.current=false;if(live.current)wait(false);}
  }
  function clear(){
    setDraft(undefined);init("");revise("");edit("");agree(false);mark(false);setSaved(false);setTitle("");tell("");
  }
  const selected=jobs.find(j=>j.id===job);
  const request=config&&aiRequest(config,purpose,en?"en":"de",excerpt,consent,job,company);
  const staff=aiStaff(purpose);
  return <View style={{gap:12}}>
    {txt(t("KI-Schreibwerkstatt","AI writing studio"),true)}
    {!config?txt(notice||t("Optionen werden geladen","Loading options")):!config.enabled?txt(t("KI ist nicht aktiviert.","AI is not enabled.")):!draft?<View style={{gap:12}}>
      {txt(t("Nur anonymisierte Notizen verwenden. Namen und Kontaktdaten entfernen. Nichts wird automatisch veröffentlicht oder verschickt.","Use anonymized notes only. Remove names and contact details. Nothing is published or sent automatically."))}
      {(config.purposes||[]).map(p=><View key={p}>{btn((purpose===p?"✓ ":"")+(labels[p]||p),()=>{choose(p);agree(false);setJob(0);setCompany(0);})}</View>)}
      {aiTarget(purpose)&&<>{txt(t("Stelle auswählen","Choose vacancy"),true)}{jobs.map(j=><View key={j.id}>{btn((job===j.id?"✓ ":"")+j.title+" · "+j.organization.name,()=>{setJob(j.id);agree(false);})}</View>)}</>}
      {["vacancy","storyboard"].includes(purpose)&&<>{txt(t("Unternehmen auswählen","Choose company"),true)}{companies.map(c=><View key={c.id}>{btn((company===c.id?"✓ ":"")+c.name,()=>{setCompany(c.id);agree(false);})}</View>)}</>}
      {purpose==="application"&&<>
        {field(t("Entwürfe pro Tag (UTC)","Drafts per day (UTC)"),daily,setDaily,4)}
        {btn(t("Limit speichern","Save limit"),()=>run(async()=>{
          const n=Number(daily);
          if(!/^\d+$/.test(daily)||!Number.isSafeInteger(n)||n<0||n>(config.max_applications??0))throw Error();
          const opts=await api<AIOptions>("ai/options/",{applications_per_day:n},"PATCH");configure(opts);agree(false);
        }))}
      </>}
      {purpose==="variant"&&config.premium_variants_left!=null&&txt(t("Premium-Varianten verfügbar: ","Premium variants left: ")+config.premium_variants_left)}
      {staff?txt(selected?.description.slice(0,2500)||""):field(t("Anonymisierte Notizen","Anonymized notes"),excerpt,v=>{edit(v);agree(false);},2500,true)}
      <View style={{gap:4}}>
        {txt(t("Ich erlaube die einmalige Verarbeitung dieser Angaben","I consent to one-time processing of this input")+(aiTarget(purpose)?t(" sowie Stellentitel, Branche und Arbeitsmodell"," plus job title, industry and employment type"):"")+" · "+(config.providers||[]).join(" / "))}
        <Switch accessibilityLabel={t("Einwilligung","Consent")} value={consent} onValueChange={agree} disabled={busy}/>
      </View>
      {btn(t("Entwurf erstellen","Create draft"),()=>run(async()=>{
        if(!request)return;agree(false);
        const result=await api<AIDraft>("ai/draft/",request);
        if(!result.requires_review||!result.id)throw Error();
        const value=aiDraftText(result,names);
        if(!live.current)return;
        setDraft(result);init(value);revise(value);
        if(purpose==="variant"&&config.premium_variants_left!=null)configure({...config,premium_variants_left:Math.max(0,config.premium_variants_left-1)});
      }),!request)}
    </View>:<View style={{gap:12}}>
      {txt((labels[purpose]||purpose)+(approved?" ✓":""),true)}
      {staff&&txt(draft.flag?t("Prüfhinweis","Potential concern"):t("Kein Hinweis erkannt","No concern detected"))}
      {draft.reasons?.map((r,i)=><Text key={i} style={{color}}>{r}</Text>)}
      {draft.fields?.map((r,i)=><Text key={i} style={{color}}>{t("Quelle ab Zeichen ","Source from character ")}{r.start+1} · {r.quote}</Text>)}
      {field(approved?t("Geprüfte Fassung","Reviewed version"):t("Prüfen und bearbeiten","Check and edit"),text,revise,purpose==="application"?1500:5000,true,!approved)}
      {!approved?<>
        {btn(t("Als geprüft markieren","Mark reviewed"),()=>run(async()=>{await api("ai/"+draft.id+"/review/",{decision:text===original?"approved":"edited"});mark(true);}),!text.trim())}
        {btn(t("Verwerfen","Discard"),()=>run(async()=>{await api("ai/"+draft.id+"/review/",{decision:"discarded"});clear();}))}
      </>:<>
        {profile.role==="candidate"&&["cv","variant","parse"].includes(purpose)&&!saved&&<>
          {field(t("Versionsname","Version name"),title,setTitle,80)}
          {btn(t("Privaten Lebenslaufentwurf speichern","Save private CV draft"),()=>run(async()=>{await api("cvs/",{action:"create",title:title.trim(),body:text.trim()});setSaved(true);tell(t("Privater Entwurf gespeichert. Separate Freigabe erforderlich.","Private draft saved. Separate approval required."));}),!title.trim()||!text.trim())}
        </>}
        {saved&&btn(t("Lebensläufe öffnen","Open CVs"),onResume)}
        {purpose==="application"&&btn(t("Bewerbungsformular öffnen","Open application form"),()=>run(()=>onApplication(job,text)))}
        {btn(t("Editor leeren","Clear editor"),clear)}
      </>}
    </View>}
    {config?.enabled&&btn(t("Letzte KI-Anfragen","Recent AI requests"),()=>run(async()=>{setHistory((await api<{attempts:Attempt[]}>("ai/usage/")).attempts);} ))}
    {history?.map(a=><View key={a.id}>{txt((labels[a.purpose]||a.purpose)+" · "+a.state+" · "+a.vendor+" / "+a.model+" · "+((a.input_tokens||0)+(a.output_tokens||0))+" tokens")}</View>)}
    {!!notice&&<Text accessibilityRole="alert" style={{color}}>{notice}</Text>}
  </View>;
}
