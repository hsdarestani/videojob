import React, { useContext, useEffect, useState } from "react";
import { Alert, Image, Switch, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import type { Api } from "./core";
import { Button, Field, Theme } from "./ui";

type Props = {
  api: Api; en: boolean; storyboard: string;
  run: (fn: () => Promise<void>) => void;
  refresh: () => Promise<void>;
};

export function StoryStudio({ api, en, storyboard, run, refresh }: Props) {
  const c = useContext(Theme);
  const t = (de: string, english: string) => en ? english : de;
  const [images, pick] = useState<ImagePicker.ImagePickerAsset[]>([]);
  const [captions, write] = useState<string[]>([]);
  const [template, style] = useState("night");
  const [seconds, time] = useState(3);
  const [fill, crop] = useState(false);
  const [stage, show] = useState(0);
  const [playing, play] = useState(false);
  const [reviewed, review] = useState(false);
  const [licensed, license] = useState(false);
  const row = {flexDirection:"row" as const, flexWrap:"wrap" as const, gap:6};

  function invalidate() {
    show(0); play(false); review(false); license(false);
  }
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      if (stage + 1 < images.length) show(stage + 1);
      else { play(false); review(true); }
    }, seconds * 1000);
    return () => clearTimeout(timer);
  }, [playing, stage, images.length, seconds]);

  async function gallery() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"], allowsMultipleSelection: true, selectionLimit: 6, orderedSelection: true, quality: 0.9,
    });
    if (result.canceled) return;
    if (result.assets.length < 2 || result.assets.length > 6 || result.assets.some(
      (image) => (image.fileSize ?? 0) > 4 * 1024 ** 2 ||
        (!!image.mimeType && !["image/jpeg","image/png"].includes(image.mimeType)),
    )) {
      Alert.alert(t("Wähle zwei bis sechs JPEG- oder PNG-Fotos bis 4 MiB.",
        "Choose two to six JPEG or PNG photos up to 4 MiB each."));
      return;
    }
    invalidate();
    pick(result.assets);
    write(result.assets.map(() => ""));
  }

  async function save() {
    const form = new FormData();
    images.forEach((image, index) => form.append("images", {
      uri: image.uri, name: image.fileName || `scene-${index}.jpg`, type: image.mimeType || "image/jpeg",
    } as unknown as Blob));
    form.append("recipe", JSON.stringify({template, seconds, framing: fill ? "fill" : "fit",
      captions: captions.map((value) => value.trim()), licensed, reviewed}));
    await api("assets/slideshow/", form);
    pick([]); write([]); invalidate();
    await refresh();
    Alert.alert(t("Video wird erstellt. Gib die fertige Datei separat frei.", "Video is processing. Approve the finished file separately."));
  }

  return <View style={{gap:12, padding:16, borderRadius:18, backgroundColor:c.panel}}>
    <Text accessibilityRole="header" style={{color:c.ink, fontWeight:"700", fontSize:18}}>
      {t("Video aus Fotos und Text", "Video from photos and text")}
    </Text>
    <Button label={t("Zwei bis sechs Fotos auswählen", "Choose two to six photos")} action={() => run(gallery)} />
    {!!images.length && <>
      <View style={{height:320, aspectRatio:9/16, alignSelf:"center", backgroundColor:"#000", overflow:"hidden", borderRadius:12}}>
        <Image accessibilityLabel={t("Szenenvorschau", "Scene preview")} source={{uri:images[stage].uri}}
          style={{width:"100%",height:"100%"}} resizeMode={fill ? "cover" : "contain"} />
        {!!captions[stage] && <Text numberOfLines={1} style={{
          position:"absolute", top:template==="sun"?"12%":"76%", width:"100%", height:"9%",
          lineHeight:28, textAlign:"center", fontSize:10, fontWeight:"700",
          color:template==="sun"?"#111":"#fff", backgroundColor:template==="sun"?"#f9cb47":template==="night"?"#0d2151":"#000",
        }}>{captions[stage]}</Text>}
      </View>
      <View style={row}>{["night","sun","plain"].map((item, index) =>
        <Button key={item} label={[t("Nacht","Night"),t("Sonne","Sun"),t("Neutral","Plain")][index]}
          variant={template===item?"primary":"soft"} action={() => {style(item);invalidate();}} />,
      )}</View>
      <Text style={{color:c.ink}}>{t("Sekunden pro Szene", "Seconds per scene")}</Text>
      <View style={row}>{[2,3,4,5,6].map((number) =>
        <Button key={number} label={String(number)} variant={seconds===number?"primary":"soft"}
          action={() => {time(number);invalidate();}} />,
      )}</View>
      <Button label={t("Hochformat ausfüllen","Fill portrait frame")} variant={fill?"primary":"soft"}
        action={() => {crop(!fill);invalidate();}} />
      {!!storyboard && <Button label={t("Titel aus geprüftem Storyboard übernehmen","Use titles from reviewed storyboard")}
        action={() => {
          const lines = storyboard.split("\n").map((line) => line.replace(/^\s*[-#*\d.)]+\s*/, "").trim()).filter(Boolean);
          write(images.map((_, index) => lines[index]?.slice(0,23) ?? ""));
          invalidate();
        }} />}
      {images.map((image,index) => <View key={index} style={{gap:6}}>
        <Field label={t("Titel für Szene","Title for scene") + " " + (index + 1)} value={captions[index]} maxLength={23}
          onChangeText={(text) => {write(captions.map((value,i) => i===index ? text : value));invalidate();}} />
        <View style={row}>
          <Button label={t("Szene ansehen","View scene")} action={() => {play(false);show(index);}} />
          {index > 0 && <Button label={t("Nach oben","Move up")} action={() => {
            const files=[...images], text=[...captions];
            [files[index],files[index-1]]=[files[index-1],files[index]];
            [text[index],text[index-1]]=[text[index-1],text[index]];
            pick(files);write(text);invalidate();
          }} />}
        </View>
      </View>)}
      <Button label={t("Vorschau vollständig abspielen","Play full preview")}
        disabled={playing||!captions.some((value) => value.trim())} action={() => {invalidate(); play(true);}} />
      <Text style={{color:c.ink}}>{t("Ich habe die Nutzungsrechte und genehmige alle Szenen.",
        "I hold the rights and approve every scene.")}</Text>
      <Switch accessibilityLabel={t("Nutzungsrechte bestätigen","Confirm usage rights")} disabled={!reviewed}
        value={licensed} onValueChange={license} />
      <Button variant="primary" label={t("Video erstellen","Create video")} disabled={!reviewed||!licensed}
        action={() => run(save)} />
    </>}
  </View>;
}
