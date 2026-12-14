import React, { useContext, useState } from "react";
import { Alert, Text, View } from "react-native";
import type { Api } from "./core";
import { Button, Field, Theme } from "./ui";

type Connection = { destination: string | null; token?: string; endpoint?: string };
type Sharing = { destination: string | null; connection?: string; shared: boolean };
type Props = { api: Api; en: boolean; run: (fn: () => Promise<void>) => void };

export function AtsConnection({ api, en, run, company }: Props & { company: number }) {
  const colors = useContext(Theme);
  const t = (de: string, english: string) => en ? english : de;
  const [data, set] = useState<Connection>();
  const [destination, edit] = useState("");
  const path = `companies/${company}/ats-connection/`;
  return <View style={{gap: 8}}>
    <Button label={t("Bewerbermanagement verbinden", "Connect an applicant tracking system")}
      action={() => data ? set(undefined) : run(async () => set(await api(path)))} />
    {data && <>
      {data.destination ? <Text style={{color: colors.ink}}>{data.destination}</Text> : (
        <Field label={t("Name des Zielsystems", "Destination name")} value={destination} onChangeText={edit} maxLength={100} />
      )}
      <Button label={data.destination ? t("Schlüssel erneuern", "Rotate key") : t("Verbindung erstellen", "Create connection")}
        disabled={!data.destination && !destination.trim()} action={() => {
          const create = () => run(async () => set(await api(path, {destination: data.destination ?? destination.trim(), consent: true})));
          if (!data.destination) create();
          else Alert.alert(t("Schlüssel erneuern?", "Rotate key?"), "", [
            {text: t("Abbrechen", "Cancel"), style: "cancel"}, {text: t("Erneuern", "Rotate"), onPress: create},
          ]);
        }} />
      {data.destination && <Button variant="ghost" label={t("Verbindung trennen", "Disconnect")}
        action={() => Alert.alert(t("Verbindung und Freigaben widerrufen?", "Revoke connection and permissions?"), "", [
          {text: t("Abbrechen", "Cancel"), style: "cancel"},
          {text: t("Widerrufen", "Revoke"), onPress: () => run(async () => set(await api(path, undefined, "DELETE")))},
        ])} />}
      {data.token && <>
        <Text style={{color: colors.ink}}>{t("Abrufadresse", "Feed URL")}</Text>
        <Text selectable style={{color: colors.ink}}>{data.endpoint}</Text>
        <Text style={{color: colors.ink}}>{t("Schlüssel für Authorization: Bearer", "Key for Authorization: Bearer")}</Text>
        <Text selectable style={{color: colors.ink}}>{data.token}</Text>
      </>}
    </>}
  </View>;
}

export function AtsConsent({ api, en, run, application }: Props & { application: number }) {
  const colors = useContext(Theme);
  const t = (de: string, english: string) => en ? english : de;
  const [data, set] = useState<Sharing>();
  const path = `applications/${application}/ats-consent/`;
  return <View style={{gap: 8}}>
    <Button label={t("Weitergabe an Bewerbermanagement", "Share with applicant tracking system")}
      action={() => data ? set(undefined) : run(async () => set(await api(path)))} />
    {data?.destination && <>
      <Text style={{color: colors.ink}}>{t(
        `${data.destination} erhält deine E-Mail-Adresse, deinen Beruf, die Stelle und den Bewerbungsstatus.`,
        `${data.destination} will receive your email, profession, vacancy and application status.`,
      )}</Text>
      <Button label={data.shared ? t("Freigabe widerrufen", "Revoke sharing") : t("Weitergabe erlauben", "Allow sharing")}
        action={() => run(async () => set(await api(path, {
          consent: !data.shared, destination: data.destination, connection: data.connection,
        })))} />
    </>}
    {data && !data.destination && <Text style={{color: colors.muted}}>{t(
      "Für diese Bewerbung ist keine Verbindung verfügbar.", "No connection is available for this application.",
    )}</Text>}
  </View>;
}
