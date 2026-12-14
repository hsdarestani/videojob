import React, { useContext, useEffect, useState } from "react";
import { Alert, Platform, Text, View } from "react-native";
import type { Api } from "./core";
import { Button, Theme } from "./ui";

type Settings = { available: boolean; enabled: boolean; invalid: boolean };
const path = "hiring/push/";
const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;

export function PushReminders({ api, en, run }: {
  api: Api; en: boolean; run: (fn: () => Promise<void>) => void;
}) {
  const colors = useContext(Theme);
  const t = (de: string, english: string) => en ? english : de;
  const [settings, set] = useState<Settings>();
  const native = Platform.OS === "android" || Platform.OS === "ios";

  useEffect(() => {
    if (!projectId || !native) return;
    let active = true;
    void api<Settings>(path).then((value) => { if (active) set(value); }).catch(() => {});
    return () => { active = false; };
  }, [native]);

  if (!projectId || !native || !settings?.available) return null;
  async function enroll() {
    const notifications = await import("expo-notifications");
    if (Platform.OS === "android") {
      await notifications.setNotificationChannelAsync("interviews", {
        name: t("Vorstellungsgespräche", "Interviews"),
        importance: notifications.AndroidImportance.DEFAULT,
      });
    }
    let permissions = await notifications.getPermissionsAsync();
    if (!permissions.granted && permissions.canAskAgain) {
      permissions = await notifications.requestPermissionsAsync();
    }
    if (!permissions.granted) {
      Alert.alert(t("Mitteilungen in den Systemeinstellungen erlauben.", "Allow notifications in your device settings."));
      return;
    }
    const { data: token } = await notifications.getExpoPushTokenAsync({ projectId });
    set(await api<Settings>(path, { token, language: en ? "en" : "de", consent: true }));
  }
  return <View style={{gap: 8}}>
    <Text style={{color: colors.ink}}>{t("Push-Erinnerungen vor Vorstellungsgesprächen", "Push reminders before interviews")}</Text>
    <Button label={settings.enabled
      ? t("Für dieses Gerät deaktivieren", "Turn off for this device")
      : settings.invalid ? t("Gerät erneut verbinden", "Reconnect this device")
      : t("Für dieses Gerät aktivieren", "Turn on for this device")}
      action={() => run(async () => {
        if (settings.enabled) set(await api<Settings>(path, undefined, "DELETE"));
        else await enroll();
      })} />
  </View>;
}
