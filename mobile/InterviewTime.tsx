import React, { useState } from "react";
import { Platform, View } from "react-native";
import Picker from "@react-native-community/datetimepicker";
import { Button } from "./ui";

export function InterviewTime({
  when,
  date,
  en,
}: {
  when: string;
  date: (value: string) => void;
  en: boolean;
}) {
  const [mode, show] = useState<"date" | "time">();
  const value = when ? new Date(when) : new Date(Date.now() + 3600000);
  const locale = en ? "en-GB" : "de-DE";
  return (
    <View style={{ gap: 8 }}>
      <Button
        label={
          when
            ? value.toLocaleDateString(locale, { dateStyle: "medium" })
            : en
              ? "Choose date"
              : "Datum wählen"
        }
        action={() => show("date")}
      />
      <Button
        label={
          when
            ? value.toLocaleTimeString(locale, { timeStyle: "short" }) +
              " · " +
              Intl.DateTimeFormat().resolvedOptions().timeZone
            : en
              ? "Choose time"
              : "Uhrzeit wählen"
        }
        action={() => show("time")}
      />
      {mode && (
        <Picker
          mode={mode}
          value={value}
          display={Platform.OS === "ios" ? "spinner" : "default"}
          minimumDate={mode === "date" ? new Date() : undefined}
          onChange={(event, selected) => {
            if (Platform.OS === "android") show(undefined);
            if (event.type === "set" && selected)
              date(
                new Date(
                  selected.getTime() - selected.getTimezoneOffset() * 60000,
                )
                  .toISOString()
                  .slice(0, 16),
              );
          }}
        />
      )}
      {mode && Platform.OS === "ios" && (
        <Button label={en ? "Done" : "Fertig"} action={() => show(undefined)} />
      )}
    </View>
  );
}
