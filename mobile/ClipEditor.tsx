import React, { useContext, useState, useEffect, useRef } from "react";
import { useEvent, useEventListener } from "expo";
import { useVideoPlayer, VideoView } from "expo-video";
import { Text, View } from "react-native";
import { Button, Field, Theme } from "./ui";

type Props = {
  uri: string;
  intro: boolean;
  en: boolean;
  busy: boolean;
  cancel: () => void;
  save: (recipe?: string) => void;
};

export function ClipEditor({ uri, intro, en, busy, cancel, save }: Props) {
  const c = useContext(Theme);
  const t = (de: string, english: string) => en ? english : de;
  const [caption, setCaption] = useState("");
  const [template, style] = useState("plain");
  const [framing, frame] = useState<"fit" | "fill">("fit");
  const [placement, place] = useState<"template" | "top" | "bottom">("template");
  const [muted, mute] = useState(false);
  const [from, start] = useState("0");
  const [to, end] = useState("");
  const [review, mark] = useState("");
  const preview = useRef("");
  const player = useVideoPlayer(uri, p => { p.timeUpdateEventInterval = 0.1; });
  const { status } = useEvent(player, "statusChange", { status: player.status });
  const source = useEvent(player, "sourceLoad");
  const duration = source?.duration ?? player.duration;
  const seconds = Math.floor(duration * 100) / 100;
  const limit = intro ? 90 : 180;
  const parse = (s: string) => /^\d{1,3}([.,]\d{1,2})?$/.test(s) ? Number(s.replace(",", ".")) : NaN;
  const first = parse(from), last = to === "" ? seconds : parse(to);
  const valid = status === "readyToPlay" && duration > 0 && duration <= limit &&
    (intro || (last <= seconds && last - first >= 1));
  const recipe = JSON.stringify({source:"clip", template, framing, placement, muted, caption:caption.trim(),
    start:first, end:last, licensed:true, reviewed:true});
  useEventListener(player, "timeUpdate", e => {
    if (preview.current===recipe && e.currentTime >= last-0.05) {
      player.pause(); mark(recipe); preview.current="";
    }
  });
  useEffect(()=>{
    preview.current="";
    mark("");
    player.pause();
    player.muted=muted;
  },[recipe,player,muted]);
  useEventListener(player,"playToEnd",()=>{if(preview.current===recipe){mark(recipe);preview.current=""}});
  const sun = template === "sun";
  const titleAtTop = placement === "top" || (placement === "template" && sun);
  return <View style={{backgroundColor:c.panel, padding:16, gap:14, borderRadius:20}}>
    <Text accessibilityRole="header" style={{fontWeight:"700", fontSize:20,color:c.ink}}>
      {intro ? t("Vorstellungsvideo","Introduction") : t("Videostudio","Video studio")}
    </Text>
    <View style={{height:320, aspectRatio:9/16, alignSelf:"center", backgroundColor:"#000", borderRadius:14,overflow:"hidden"}}>
      <VideoView style={{flex:1}} player={player} nativeControls={false}
        surfaceType="textureView" contentFit={framing === "fill" ? "cover" : "contain"} />
      {(template !== "plain" || !!caption.trim()) && <Text numberOfLines={1} adjustsFontSizeToFit
        style={{position:"absolute",top:titleAtTop?"12%":"76%",width:"100%",height:"9%",textAlign:"center",
          textAlignVertical:"center",lineHeight:28,fontSize:10,fontWeight:"700",color:sun?"#111":"white",
          backgroundColor:sun?"#f9cb47":template==="night"?"#0d2151":"black"}}>{caption}</Text>}
    </View>
    <Text accessibilityLiveRegion="polite" style={{color:status==="error" || duration>limit ? c.danger:c.muted}}>
      {status==="error" ? t("Video nicht lesbar","Unable to read clip") :
        (Number.isFinite(seconds) ? seconds : "…")+" s · "+t("Maximal ","Limit ")+limit+" s"}
    </Text>
    {!intro && <>
      <View style={{flexDirection:"row",gap:12}}>
        <View style={{flex:1}}><Field label="Start (s)" value={from} keyboardType="decimal-pad" onChangeText={start}/></View>
        <View style={{flex:1}}><Field label={t("Ende (s)","End (s)")} value={to} placeholder={String(seconds)} keyboardType="decimal-pad" onChangeText={end}/></View>
      </View>
      <Field label={t("Einblendung","Caption")} value={caption} maxLength={23} onChangeText={setCaption}/>
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
        {["plain","night","sun"].map((v,i)=><Button key={v} label={[t("Klar","Plain"),t("Nacht","Night"),t("Sonne","Sun")][i]}
          variant={template===v?"primary":"soft"} action={()=>style(v)}/>)}
      </View>
      <Text style={{color:c.ink}}>{t("Bildausschnitt","Framing")}</Text>
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
        <Button label={t("Ganzes Bild","Fit entire image")} variant={framing==="fit"?"primary":"soft"} action={()=>frame("fit")}/>
        <Button label={t("Hochformat ausfüllen","Fill portrait frame")} variant={framing==="fill"?"primary":"soft"} action={()=>frame("fill")}/>
      </View>
      <Text style={{color:c.ink}}>{t("Titelposition","Title placement")}</Text>
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>
        {(["template","top","bottom"] as const).map((value,i)=><Button key={value}
          label={[t("Wie Vorlage","Match template"),t("Oben","Top"),t("Unten","Bottom")][i]}
          variant={placement===value?"primary":"soft"} action={()=>place(value)}/>)}
      </View>
      <Button label={muted?t("Ton wiederherstellen","Restore audio"):t("Ton entfernen","Remove audio")}
        variant="soft" action={()=>mute(!muted)}/>
    </>}
    <Button label={t("Vorschau abspielen","Play preview")} disabled={!valid||busy}
      action={()=>{mark("");preview.current=recipe;player.currentTime=first;player.play();}}/>
    <Button variant="primary" label={t("Rechte bestätigen und hochladen","Confirm rights and upload")}
      disabled={!valid||review!==recipe||busy} action={()=>{player.pause();save(intro?undefined:recipe);}}/>
    <Button variant="ghost" label={t("Verwerfen","Discard")} disabled={busy} action={cancel}/>
  </View>;
}
