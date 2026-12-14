import {InterviewTime} from "./InterviewTime";
import { Button, Field, Theme } from "./ui";
import React,{useEffect,useRef,useState} from "react";
import {Alert,Linking,Share,Text,View} from "react-native";
import {Api,Company,Job,Shift,instant,courseLink} from "./core";
type Programme={id:number;kind:string;title:string;description:string;organization:string;starts:string;ends:string;capacity:number;occupied:number;registered:boolean;published:boolean;fair?:number|null;fair_title?:string;provider?:string;video_live?:boolean;manageable?:boolean};
type Agenda={title:string;registered:boolean;sessions:Programme[]};
type Question={id:number;body:string;answer:string};
type Network={companies:{id:number;name:string}[];pool:{company_id:number;company__name:string}[]};
type Card={card:string;profession:string;city:string};
type Row={profession?:string;created:string;id:number;confirmed:boolean;application:number|null};
function useControls(en:boolean,color:string){
 const t=(de:string,eng:string)=>en?eng:de;
 const [busy,wait]=useState(false),[notice,tell]=useState("");
 const lock=useRef(false);
 async function run(fn:()=>Promise<void>){if(lock.current)return;lock.current=true;wait(true);tell("");try{await fn();}catch{tell(t("Vorgang nicht verfügbar. Prüfe Eingaben und Berechtigung.","Action unavailable. Check input and access."));}finally{lock.current=false;wait(false);}}
 const txt=(s:string,bold=false)=><Text style={{color,fontSize:bold?19:15,fontWeight:bold?"700":"400"}}>{s}</Text>;
 const btn=(label:string,action:()=>void,disabled=false)=><Button label={label} action={action} disabled={busy||disabled}/>;
 const field=(label:string,value:string,setter:(v:string)=>void,maxLength:number,multiline=false,editable=true)=><Field label={label} value={value} onChangeText={setter} maxLength={maxLength} multiline={multiline} editable={!busy&&editable}/>;
 const confirm=(label:string,fn:()=>Promise<void>)=>Alert.alert(label,t("Aktion bestätigen?","Confirm action?"),[{text:t("Abbrechen","Cancel"),style:"cancel"},{text:t("Bestätigen","Confirm"),onPress:()=>void run(fn)}]);
 return {t,txt,btn,field,confirm,run,notice,tell};
}
export function Community({api,jobs,candidate,en,color}:{api:Api;jobs:Job[];candidate:boolean;en:boolean;color:string}){
 const {t,txt,btn,field,confirm,run,notice,tell}=useControls(en,color);
 const theme=React.useContext(Theme);
 const [editing,edit]=useState(false),[offices,setOffices]=useState("");
 const locations=offices.split("\n").map(v=>v.trim()).filter(Boolean);
 const [events,setEvents]=useState<Programme[]>([]),[network,setNetwork]=useState<Network>();
 const [agenda,setAgenda]=useState<{id:number;data:Agenda}>();
 const [companies,setCompanies]=useState<Company[]>([]),[fairs,setFairs]=useState<Programme[]>([]);
 const [selected,select]=useState(0),[room,setRoom]=useState(0),[questions,setQuestions]=useState<Question[]>([]);
 const owner=companies.find(c=>c.id===selected && c.owner);
 const [cards,setCards]=useState<Card[]>([]),[cardDetail,setCardDetail]=useState<Record<string,unknown>>({});
 const [question,setQuestion]=useState(""),[answer,setAnswer]=useState(""),[answerId,setAnswerId]=useState(0);
 const [refJob,setRefJob]=useState(0),[code,setCode]=useState(""),[refCode,setRefCode]=useState("");
 const [kind,setKind]=useState("live"),[title,setTitle]=useState(""),[description,setDescription]=useState("");
 const [starts,setStarts]=useState(""),[ends,setEnds]=useState(""),[capacity,setCapacity]=useState("20");
 const [fair,setFair]=useState(0),[provider,setProvider]=useState("");
 async function load(){setEvents(await api<Programme[]>("programmes/"));if(candidate)setNetwork(await api<Network>("network/"));else{setCompanies((await api<Company[]>("companies/")).filter(c=>c.approved));setFairs(await api<Programme[]>("programmes/?fairs=1"));}if(agenda)setAgenda({id:agenda.id,data:await api<Agenda>(`programmes/${agenda.id}/agenda/`)});}
 useEffect(()=>{void run(load);},[]);
 async function networkAction(action:string,data:object){setNetwork(await api<Network>("network/",{action,...data}));}
 async function roomAction(id:number,action?:string,data:object={}){setRoom(0);setQuestions([]);const rows=await api<Question[]>("programmes/"+id+"/",action?{action,...data}:undefined);if(Array.isArray(rows)){setRoom(id);setQuestions(rows);}else await load();}
 const stamp=(v:string)=>new Date(v).toLocaleString(en?"en-GB":"de-DE");
 const kinds:Record<string,string>={live:t("Live-Recruiting","Live recruiting"),fair:t("Karrieremesse","Career fair"),course:t("Kurs","Course")};
 return <View style={{gap:12}}>
 {txt(t("Karriere und Community","Career and community"),true)}
 {btn(t("Aktualisieren","Refresh"),()=>run(async()=>{setRoom(0);setQuestions([]);setCards([]);setCardDetail({});await load();}))}
 {candidate&&network&&<>
 {txt("Talent Pool",true)}
 {network.companies.map(c=>{const joined=network.pool.some(p=>p.company_id===c.id);return <View key={c.id}>{btn((joined?t("Verlassen","Leave"):t("Beitreten","Join"))+" · "+c.name,()=>confirm(joined?t("Freigabe widerrufen","Revoke access"):t("Profil für dieses Unternehmen freigeben","Share profile with this company"),()=>networkAction(joined?"leave":"join",{company:c.id,...(!joined?{consent:true}:{})})))}</View>;})}
 {network.pool.filter(p=>!network.companies.some(c=>c.id===p.company_id)).map(p=><View key={p.company_id}>{btn(t("Verlassen","Leave")+" · "+p.company__name,()=>confirm(t("Freigabe widerrufen","Revoke access"),()=>networkAction("leave",{company:p.company_id})))}</View>)}
 {txt(t("Empfehlungsprogramm","Referral program"),true)}
 {jobs.map(j=><View key={j.id}>{btn((refJob===j.id?"✓ ":"")+j.title,()=>{setRefJob(j.id);setCode("");})}</View>)}
 {btn(t("Empfehlungscode erstellen","Create referral code"),()=>run(async()=>{const r=await api<{code:string}>("network/",{action:"refer",job:refJob});setCode(r.code);}),!refJob)}
 {!!code&&<>{txt(code)}{btn(t("Code teilen","Share code"),()=>run(async()=>{await Share.share({message:code});}))}</>}
 {field(t("Empfehlungscode eingeben","Enter referral code"),refCode,setRefCode,36)}
 {btn(t("Bewerbung zuordnen","Attribute application"),()=>confirm(t("Empfehlung bestätigen","Confirm referral"),async()=>{await networkAction("attribute",{code:refCode.trim(),consent:true});setRefCode("");tell(t("Zuordnung gespeichert","Attribution saved"));}),!refCode.trim())}
 </>}
 {!candidate&&<>
 {txt(t("Unternehmen auswählen","Choose company"),true)}
 {companies.map(c=><View key={c.id}>{btn((selected===c.id?"✓ ":"")+c.name,()=>{select(c.id);edit(false);setCards([]);setCardDetail({});})}</View>)}
 {owner&&<View style={{backgroundColor:theme.panel,padding:16,borderRadius:18,gap:12}}>
   {txt(owner.name,true)}
   {editing ? <>
     {field(t("Ein Standort pro Zeile","One office per line"),offices,setOffices,5050,true)}
     {txt(locations.length+" / 50")}
     {btn(t("Standorte speichern","Save locations"),()=>confirm(t("Standorte aktualisieren","Update locations"),async()=>{
       const updated=await api<Company>("companies/"+owner.id+"/content/",{locations},"PATCH");
       setCompanies(all=>all.map(c=>c.id===owner.id?{...c,locations:updated.locations}:c));
       edit(false);
     }),locations.length>50 || locations.some(v=>v.length>100))}
     {btn(t("Abbrechen","Cancel"),()=>edit(false))}
   </> : <>
     {txt(owner.locations.join("  ·  ")||t("Noch keine Standorte","No offices added"))}
     {btn(t("Standorte bearbeiten","Edit locations"),()=>{setOffices(owner.locations.join("\n"));edit(true);})}
   </>}
 </View>}
 {btn(t("Talent Pool laden","Load talent pool"),()=>run(async()=>{setCards(await api<Card[]>("network/?company="+selected));setCardDetail({});}),!selected)}
 {cards.map(c=><View key={c.card}>{txt(c.profession+" · "+c.city)}{btn(t("Freigegebene Angaben ansehen","View shared details"),()=>run(async()=>{setCardDetail({});setCardDetail(await api<Record<string,unknown>>("network/?company="+selected,{card:c.card}));}))}</View>)}
 {Object.entries(cardDetail).map(([k,v])=><Text key={k} style={{color}}>{k} · {String(v)}</Text>)}
 {txt(t("Veranstaltung vorschlagen","Propose event"),true)}
 {Object.keys(kinds).map(k=><View key={k}>{btn((kind===k?"✓ ":"")+kinds[k],()=>{setKind(k);setFair(0);setProvider("");})}</View>)}
 {kind==="live"&&<>{btn((!fair?"✓ ":"")+t("Eigenständig","Standalone"),()=>setFair(0))}{fairs.map(e=><View key={e.id}>{btn((fair===e.id?"✓ ":"")+e.title,()=>setFair(e.id))}</View>)}</>}
 {field(t("Titel","Title"),title,setTitle,120)}{field(t("Veranstaltungsbeschreibung","Event description"),description,setDescription,1000,true)}
 {field(t("Beginn (JJJJ-MM-TT HH:mm)","Start (YYYY-MM-DD HH:mm)"),starts,setStarts,16)}
 {field(t("Ende (JJJJ-MM-TT HH:mm)","End (YYYY-MM-DD HH:mm)"),ends,setEnds,16)}
 {field(t("Kapazität","Capacity"),capacity,setCapacity,3)}
 {kind==="course"&&field(t("Zugelassener HTTPS-Link (optional)","Approved HTTPS link (optional)"),provider,setProvider,500)}
 {btn(t("Zur Prüfung einreichen","Submit for review"),()=>run(async()=>{const a=instant(starts),b=instant(ends),n=Number(capacity);if(!a||!b||Date.parse(a)>=Date.parse(b)||!Number.isInteger(n)||n<1||n>500)throw Error();await api("programmes/",{company:selected,kind,title:title.trim(),description:description.trim(),starts:a,ends:b,capacity:n,fair:fair||null,provider:provider.trim()||null});setTitle("");setDescription("");setStarts("");setEnds("");await load();tell(t("Zur Prüfung eingereicht","Pending review"));}),!selected||!title.trim()||!description.trim())}
 </>}
 {txt(agenda?.data.title||t("Veranstaltungen und Kurse","Events and courses"),true)}
 {agenda&&btn(t("Alle Veranstaltungen","All events"),()=>{setRoom(0);setQuestions([]);setAgenda(undefined);})}
 {!(agenda?.data.sessions??events).length&&!notice&&txt(t("Keine Veranstaltungen verfügbar.","No events available."))}
 {(agenda?.data.sessions??events).map(e=><View key={e.id} style={{gap:10,padding:16,borderRadius:18,backgroundColor:theme.panel,borderWidth:1,borderColor:theme.line}}>
 <Text style={{color:theme.accent,fontWeight:"700"}}>{e.registered?t("Angemeldet","Registered"):kinds[e.kind]}</Text>
 <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:e.capacity,now:e.occupied}} style={{height:5,borderRadius:4,backgroundColor:theme.line}}>
   <View style={{height:5,borderRadius:4,width:(Math.min(100,100*e.occupied/Math.max(1,e.capacity))+"%") as `${number}%`,backgroundColor:theme.accent}}/>
 </View>
 {txt((e.fair_title?e.fair_title+" / ":"")+e.title,true)}
 {txt(kinds[e.kind]+" · "+e.organization+" · "+e.occupied+"/"+e.capacity)}{txt(stamp(e.starts)+" – "+stamp(e.ends))}{txt(e.description)}
 {e.kind==="fair"&&e.published&&btn(t("Messeprogramm öffnen","Open fair agenda"),()=>run(async()=>{
   setRoom(0);setQuestions([]);setAgenda({id:e.id,data:await api<Agenda>(`programmes/${e.id}/agenda/`)});
 }))}
 {!!e.provider&&!!courseLink(e.provider)&&btn(t("Kurs öffnen","Open course"),()=>confirm(t("Externe Kursseite öffnen","Open external course site"),async()=>{await Linking.openURL(courseLink(e.provider!)!);}))}
 {!candidate?(e.published ? (e.manageable!==false&&btn(t("Veröffentlichung beenden","Unpublish"),()=>confirm(t("Veröffentlichung beenden","Unpublish"),()=>roomAction(e.id,"close")))) : txt(t("Nicht veröffentlicht","Unpublished"))):e.registered?btn(t("Abmelden","Cancel attendance"),()=>confirm(t("Abmelden und Fragen löschen","Cancel and erase questions"),()=>roomAction(e.id,"cancel"))):e.fair&&!(agenda?.id===e.fair?agenda?.data.registered:events.some(f=>f.id===e.fair&&f.registered))?txt(t("Zuerst zur Messe anmelden","Register for the fair first")):btn(t("Anmelden","Register"),()=>confirm(t("Teilnahme bestätigen","Consent to attendance"),()=>roomAction(e.id,"register",{consent:true})),e.occupied>=e.capacity)}
 {((!candidate&&e.manageable!==false)||e.registered)&&e.published&&Date.parse(e.starts)<=Date.now()&&Date.now()<Date.parse(e.ends)&&<>
   {e.video_live&&btn(candidate?t("Livevideo ansehen","Watch live video"):t("Livevideo starten","Start live video"),()=>run(async()=>{
     const {url}=await api<{url:string}>(`programmes/${e.id}/live/ticket/`,{consent:true});
     if(!/^https:\/\/videojob\.smarbiz\.sbs\/live\/\d+#access=[A-Za-z0-9_-]{43}$/.test(url))throw Error();
     await Linking.openURL(url.replace("#access=", `?lang=${en?"en":"de"}#access=`));
   }))}
   {btn(t("Fragen laden","Load questions"),()=>run(()=>roomAction(e.id)))}
 </>}
 {room===e.id&&<>
 {candidate&&<>{field(t("Frage","Question"),question,setQuestion,500,true)}{btn(t("Fragen","Ask"),()=>run(async()=>{await roomAction(e.id,"ask",{body:question.trim()});setQuestion("");}),!question.trim())}</>}
 {questions.map(q=><View key={q.id}>{txt(q.body,true)}{txt(q.answer)}
 {!candidate&&<>{btn(t("Antwort schreiben","Write answer"),()=>{setAnswerId(q.id);setAnswer(q.answer);})}
 {answerId===q.id&&<>{field(t("Antwort","Answer"),answer,setAnswer,800,true)}{btn(t("Antwort veröffentlichen","Publish answer"),()=>run(async()=>{await roomAction(e.id,"answer",{id:q.id,answer:answer.trim()});setAnswerId(0);}),!answer.trim())}</>}
 {btn(t("Ausblenden","Hide"),()=>confirm(t("Frage ausblenden","Hide question"),()=>roomAction(e.id,"hide",{id:q.id})))}
 {btn(t("Person sperren","Ban attendee"),()=>confirm(t("Person sperren","Ban attendee"),()=>roomAction(e.id,"ban",{id:q.id})))}</>}
 </View>)}
 </>}
 </View>)}
 {!!notice&&<Text accessibilityRole="alert" style={{color}}>{notice}</Text>}
 </View>;
}
export function ShiftPanel({api,job,candidate,en,color,applicationEligible=false}:{
 api:Api;job:number;candidate:boolean;en:boolean;color:string;applicationEligible?:boolean;
}){
 const {t,txt,btn,field,confirm,run,notice}=useControls(en,color);
 const [rows,set]=useState<Shift[]>(),[requests,read]=useState<Row[]>([]),[active,select]=useState(0);
 const [starts,start]=useState(""),[ends,end]=useState(""),[capacity,cap]=useState("1"),[direct,mode]=useState(true);
 const load=async()=>set(await api<Shift[]>("jobs/"+job+"/shifts/"));
 return <View style={{gap:8}}>{btn(t("Schichten laden","Load shifts"),()=>run(load))}
 {rows&&!candidate&&<>{txt(t("Schichtbeginn","Shift start"))}<InterviewTime en={en} when={starts} date={start}/>{txt(t("Schichtende","Shift end"))}<InterviewTime en={en} when={ends} date={end}/>{field(t("Kapazität","Capacity"),capacity,cap,3)}
 {btn((direct?"✓ ":"")+t("Direkte Buchung","Direct booking"),()=>mode(!direct))}
 {btn(t("Schicht erstellen","Create shift"),()=>run(async()=>{const a=instant(starts),b=instant(ends),n=Number(capacity);if(!a||!b||Date.parse(a)>=Date.parse(b)||!Number.isInteger(n)||n<1||n>500)throw Error();await api("jobs/"+job+"/shifts/",{starts:a,ends:b,capacity:n,direct});await load();}))}</>}
 {rows?.map(s=><View key={s.id} style={{gap:6}}>{txt(new Date(s.starts).toLocaleString(en?"en-GB":"de-DE")+" – "+new Date(s.ends).toLocaleString(en?"en-GB":"de-DE")+" · "+Intl.DateTimeFormat().resolvedOptions().timeZone+" · "+(s.occupied??0)+"/"+s.capacity)}{txt(s.direct?t("Direkt","Direct"):t("Mit Bewerbung","With application"))}
 {!candidate?btn(t("Anfragen anzeigen","View requests"),()=>run(async()=>{read([]);read(await api<Row[]>("shifts/"+s.id+"/requests/"));select(s.id); })):
 !s.direct&&!s.reserved&&!applicationEligible?txt(t("Mit einer aktiven, nicht anonymen Bewerbung kannst du diese Schicht anfragen.","An active application with your identity shared is required to request this shift.")):
 btn(s.reserved?t("Buchung stornieren","Cancel reservation"):s.direct?t("Buchen","Book"):t("Anfragen","Request"),()=>confirm(s.reserved?t("Stornieren","Cancel"):s.direct?t("Schicht buchen","Book shift"):t("Schicht anfragen","Request shift"),async()=>{await api("shifts/"+s.id+"/reserve/",s.reserved?undefined:{consent:true},s.reserved?"DELETE":"POST");await load();}),s.direct&&!s.reserved&&(s.occupied??0)>=s.capacity)}
 {candidate&&s.reserved&&txt(s.confirmed?t("Bestätigt","Confirmed"):t("Ausstehend","Pending"))}
 {active===s.id&&requests.map((r,i)=><View key={r.id}>{txt((r.profession||t("Anfrage","Request")+" "+(i+1))+" · "+new Date(r.created).toLocaleString(en?"en-GB":"de-DE")+" · "+(r.confirmed?t("Bestätigt","Confirmed"):t("Ausstehend","Pending")))}{!r.confirmed&&["confirm","decline"].map(action=><View key={action}>{btn(action==="confirm"?t("Bestätigen","Confirm"):t("Ablehnen","Decline"),()=>confirm(t("Entscheidung bestätigen","Confirm decision"),async()=>{read(await api<Row[]>("shifts/"+s.id+"/requests/",{action,reservation:r.id,consent:true}));await load();}))}</View>)}</View>)}
 </View>)}{rows?.length===0&&txt(t("Keine Schichten","No shifts"))}{!!notice&&txt(notice)}</View>;
}

type Booking = Pick<Shift,"id"|"starts"|"ends"|"confirmed"> & {
  company:string|null; job:string|null; city:string|null;
};
export function MyShifts({api,en,color}:{api:Api;en:boolean;color:string}){
  const [rows,set]=useState<Booking[]>(),[busy,wait]=useState(false),[error,fail]=useState(false);
  const lock=useRef(false);
  const t=(de:string,eng:string)=>en?eng:de;
  const stamp=(at:string)=>new Date(at).toLocaleString(en?"en-GB":"de-DE",{dateStyle:"medium",timeStyle:"short"});
  async function load(cancel?:number){
    if(lock.current)return;
    lock.current=true;wait(true);fail(false);
    try{
      if(cancel)await api("shifts/"+cancel+"/reserve/",undefined,"DELETE");
      set(await api<Booking[]>("shifts/mine/"));
    }catch{set(undefined);fail(true)}
    finally{wait(false);lock.current=false}
  }
  return <View style={{gap:10}}>
    <Button disabled={busy} action={()=>rows?set(undefined):load()} label={busy?t("Wird geladen…","Loading…"):rows?t("Schichten ausblenden","Hide shifts"):t("Meine Schichten","My shifts")} />
    {error&&<Text accessibilityRole="alert" style={{color}}>{t("Bitte erneut laden.","Please reload your bookings.")}</Text>}
    {rows?.length===0&&<Text style={{color}}>{t("Keine bevorstehenden Schichten","No upcoming shifts")}</Text>}
    {!!rows?.length&&<Text style={{color}}>{Intl.DateTimeFormat().resolvedOptions().timeZone}</Text>}
    {rows?.map(row=><View key={row.id} style={{gap:6}}>
      <Text style={{color,fontWeight:"700"}}>{row.job||t("Stelle nicht mehr verfügbar","Listing no longer available")}</Text>
      {!!row.company&&<Text style={{color}}>{row.company} · {row.city}</Text>}
      <Text style={{color}}>{stamp(row.starts)} – {stamp(row.ends)}</Text>
      <Text style={{color}}>{row.confirmed?t("Bestätigt","Confirmed"):t("Angefragt","Requested")}</Text>
      <Button disabled={busy} label={t("Stornieren","Cancel booking")} action={()=>
        Alert.alert(t("Schicht stornieren?","Cancel this shift?"),stamp(row.starts),[
          {text:t("Behalten","Keep"),style:"cancel"},
          {text:t("Stornieren","Cancel booking"),style:"destructive",onPress:()=>load(row.id)}
        ])}/>
    </View>)}
  </View>;
}
