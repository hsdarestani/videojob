import React, { createContext, useContext, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from "react-native";
import Feather from "@expo/vector-icons/Feather";

export const lime = "#c3fa63";
export const ink = "#11141c";
export const palette = {
  dark: {
    bg: "#0c0f16",
    panel: "#171c27",
    ink: "#f7f8fb",
    muted: "#aeb7c9",
    accent: "#b9a6ff",
    soft: "#29243f",
    line: "#353b49",
    danger: "#ff9f9f",
  },
  light: {
    bg: "#f5f6fa",
    panel: "#ffffff",
    ink,
    muted: "#566074",
    accent: "#6144c7",
    soft: "#ebe6ff",
    line: "#d3d8e4",
    danger: "#ac2340",
  },
};
export const Theme = createContext(palette.dark);
type Icon = React.ComponentProps<typeof Feather>["name"];
type Action = {
  label: string;
  action: () => void;
  disabled?: boolean;
  icon?: Icon;
};

export function Button({
  label,
  action,
  disabled,
  icon,
  variant = "soft",
}: Action & {
  variant?: "soft" | "primary" | "menu" | "danger" | "ghost";
}) {
  const c = useContext(Theme);
  const menu = variant === "menu" || variant === "danger";
  const bg =
    variant === "primary" ? lime : variant === "soft" ? c.soft : "transparent";
  const color =
    variant === "primary" ? ink : variant === "danger" ? c.danger : c.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={action}
      style={({ pressed }) => [
        s.action,
        {
          backgroundColor: bg,
          opacity: disabled ? 0.48 : pressed ? 0.65 : 1,
          justifyContent: menu ? "flex-start" : "center",
        },
      ]}
    >
      {icon && <Feather name={icon} size={19} color={color} />}
      <Text
        style={{
          color,
          fontSize: 15,
          fontWeight: "600",
          flexShrink: 1,
          textAlign: menu ? "left" : "center",
        }}
      >
        {label}
      </Text>
      {menu && (
        <Feather
          name="chevron-right"
          color={c.muted}
          size={18}
          style={{ marginLeft: "auto" }}
        />
      )}
    </Pressable>
  );
}

export function Tab({
  label,
  action,
  icon,
  selected,
  disabled,
  accessibilityLabel,
}: Action & {
  icon: Icon;
  selected: boolean;
  accessibilityLabel?: string;
}) {
  const c = useContext(Theme);
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={accessibilityLabel || label}
      disabled={disabled}
      onPress={action}
      style={({ pressed }) => [
        s.tab,
        {
          backgroundColor: selected ? c.soft : pressed ? c.line : "transparent",
        },
      ]}
    >
      <Feather name={icon} color={selected ? c.accent : c.muted} size={21} />
      <Text
        style={{
          textAlign: "center",
          fontSize: 11,
          fontWeight: "600",
          color: selected ? c.accent : c.muted,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Input({ style, ...props }: TextInputProps) {
  const c = useContext(Theme);
  const [focus, setFocus] = useState(false);
  return (
    <TextInput
      placeholderTextColor={c.muted}
      selectionColor={c.accent}
      onFocus={() => setFocus(true)}
      onBlur={() => setFocus(false)}
      style={[
        s.input,
        {
          color: c.ink,
          backgroundColor: c.panel,
          borderColor: focus ? c.accent : c.line,
        },
        props.multiline && { minHeight: 108, textAlignVertical: "top" },
        style,
      ]}
      {...props}
    />
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const c = useContext(Theme);
  return (
    <View style={{ gap: 7 }}>
      <Text style={{ fontWeight: "600", fontSize: 14, color: c.muted }}>
        {label}
      </Text>
      <Input accessibilityLabel={label} {...props} />
    </View>
  );
}

const s = StyleSheet.create({
  action: {
    minHeight: 48,
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: 15,
  },
  tab: {
    flex: 1,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 5,
    borderRadius: 16,
  },
  input: {
    padding: 14,
    minHeight: 50,
    borderRadius: 14,
    fontSize: 16,
    borderWidth: 1,
  },
});
