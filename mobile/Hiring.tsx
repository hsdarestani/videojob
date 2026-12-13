import React,{useEffect,useRef,useState} from "react";
import {Alert,Pressable,Share,Text,TextInput,View} from "react-native";
import {Api,HiringState,agreementAction} from "./core";
type Props={api:Api;id:number;candidate:boolean;en:boolean;color:string;reload:()=>Promise<void>};
export function Hiring({api,id,candidate,en,color,reload}:Props){
  const t=(de:string,eng:string)=>en?eng:de;
  const [state,set]=useState<HiringState>(),[terms,edit]=useState(""),[envelope,setEnvelope]=useState("");
  const [score,setScore]=useState("5"),[comment,setComment]=useState(""),[availability,setAvailability]=useState("unavailable");
  const [notice,tell]=useState(""),[busy,wait]=useState(false);
  const lock=useRef(false),live=useRef(true);
  const base="hiring/"+id+"/",doc=state?.agreement;
  async function run(fn:()=>Promise<void>){
    if(lock.current)return;lock.current=true;wait(true);tell("");
    try{await fn();}catch{if(live.current){set(undefined);tell(t("Zugriff oder Vorgang nicht verfügbar.","Access or action unavailable."));}}
    finally{lock.current=false;if(live.current)wait(false);}
  }
  useEffect(()=>{
    live.current=true;
    return()=>{live.current=false;};
  },[]);
  const refresh=async()=>{const result=await api<HiringState>(base);if(live.current)set(result);};
  function perform(action:string,value=""){
    if(!state)return;
    const payload=agreementAction(state,candidate,action,value);
    if(!payload)return;
    Alert.alert(t("Vorgang bestätigen","Confirm action"),action==="acknowledge"?t("Nur Empfang bestätigen, keine Unterschrift.","Acknowledge receipt only, not a signature."):t("Die Aktion betrifft die angezeigte Vertragsversion.","This action concerns the displayed agreement version."),[
      {text:t("Abbrechen","Cancel"),style:"cancel"},
      {text:t("Bestätigen","Confirm"),onPress:()=>void run(async()=>{
        const result=await api<HiringState>(base,payload);
        if(live.current)set(result);
        await reload();
      })}
    ]);
  }
  const txt=(s:string,bold=false)=><Text style={{color,fontSize:bold?19:15,fontWeight:bold?"700":"400"}}>{s}</Text>;
  const btn=(label:string,action:()=>void,disabled=false)=><Pressable accessibilityRole="button" disabled={busy||disabled} onPress={action} style={{padding:12,borderRadius:12,backgroundColor:"#d8e6ff",opacity:busy||disabled?0.5:1}}><Text style={{color:"#101117",fontWeight:"700"}}>{label}</Text></Pressable>;
  const field=(label:string,value:string,setter:(s:string)=>void,maxLength:number,multiline=false)=><View style={{gap:4}}>{txt(label)}<TextInput accessibilityLabel={label} value={value} onChangeText={setter} maxLength={maxLength} editable={!busy} multiline={multiline} style={{backgroundColor:"white",color:"#101117",padding:12,borderRadius:12,minHeight:multiline?100:44}}/></View>;
  return <View style={{gap:10}}>
    {txt(t("Vertrag und Einstellung","Agreement and hiring"),true)}
    {btn(t("Vertragsstand abrufen","Load agreement status"),()=>run(refresh))}
    {state&&!doc&&!candidate&&["offer","negotiation"].includes(state.status)&&<>
      {field(t("Vertragstext","Terms"),terms,edit,16000,true)}
      {txt(t("Platzhalter","Placeholders")+" · {company} {position} {city}")}
      {btn(t("Entwurf speichern und prüfen","Save and preview draft"),()=>perform("draft",terms),!terms.trim())}
    </>}
    {state&&!doc&&candidate&&txt(t("Noch kein Vertrag zugestellt.","No agreement delivered yet."))}
    {doc&&<>
      {txt(doc.terms)}{txt("SHA-256 · "+doc.digest)}
      {txt(doc.signed?t("Unterzeichnet","Signed"):doc.envelope?t("Unterschrift ausstehend","Awaiting signature"):doc.consented?t("Signaturfreigabe erteilt","Signing authorized"):doc.acknowledged?t("Empfang bestätigt","Receipt acknowledged"):doc.delivered?t("Zugestellt","Delivered"):t("Entwurf","Draft"),true)}
      {!state?.external&&txt(t("Externe Signatur nicht aktiviert.","External signing is not enabled."))}
      {btn(t("Vertragstext und Nachweis teilen","Share terms and evidence"),()=>run(async()=>{
        const current=await api<HiringState>(base);
        if(!current.agreement||current.agreement.reference!==doc.reference||current.agreement.digest!==doc.digest)throw Error();
        const d=current.agreement;
        await Share.share({message:d.terms+"\n\nSHA-256: "+d.digest+"\nReference: "+d.reference+(d.evidence_digest?"\nEvidence SHA-256: "+d.evidence_digest:"")});
      }))}
      {(["deliver","void","acknowledge","authorize"] as const).map(action=>state&&agreementAction(state,candidate,action)?<View key={action}>{btn(({deliver:t("Vertrag zustellen","Deliver agreement"),void:t("Version zurückziehen","Void version"),acknowledge:t("Nur Empfang bestätigen","Acknowledge receipt only"),authorize:t("Externe Signatur erlauben","Authorize external signature")})[action],()=>perform(action))}</View>:null)}
      {!candidate&&state?.external&&doc.consented&&!doc.envelope&&!doc.signed&&<>
        {field(t("Vorgangsnummer des Signaturdienstes","Signature provider envelope ID"),envelope,setEnvelope,128)}
        {btn(t("Verknüpfen","Link envelope"),()=>perform("link",envelope),!agreementAction(state,candidate,"link",envelope))}
      </>}
    </>}
    {candidate&&state?.status==="hired"&&(state.feedback?txt(t("Rückmeldung erhalten","Feedback received")):<>
      {field(t("Bewertung (1–5)","Rating (1–5)"),score,setScore,1)}
      {field(t("Private Rückmeldung","Private feedback"),comment,setComment,1000,true)}
      {["active","open","unavailable"].map(v=><View key={v}>{btn((availability===v?"✓ ":"")+({active:t("Aktiv","Active"),open:t("Offen","Open"),unavailable:t("Nicht verfügbar","Unavailable")} as Record<string,string>)[v],()=>setAvailability(v))}</View>)}
      {btn(t("Feedback senden und Profil aktualisieren","Send feedback and update profile"),()=>Alert.alert(t("Bestätigen","Confirm"),t("Private Rückmeldung und neue Verfügbarkeit speichern?","Save private feedback and new availability?"),[{text:t("Abbrechen","Cancel"),style:"cancel"},{text:t("Bestätigen","Confirm"),onPress:()=>run(async()=>{await api(base+"feedback/",{score:Number(score),comment,availability,consent:true});await refresh();await reload();})}]),!/^[1-5]$/.test(score))}
    </>)}
    {!!notice&&<Text accessibilityRole="alert" style={{color}}>{notice}</Text>}
  </View>;
}
