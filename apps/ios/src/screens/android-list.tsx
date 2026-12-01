import type { ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  useColorScheme,
  View,
} from "react-native";
import type { SFSymbol } from "sf-symbols-typescript";
import { Sym } from "@/components/sym";
import { ACCENT } from "@/lib/theme";

/*
 * Android's take on the grouped lists iPhone draws with SwiftUI (Library,
 * Settings): Material-style rows under small section titles.
 */

export function useListColors() {
  const dark = useColorScheme() === "dark";
  return {
    background: dark ? "#0f0f0f" : "#ffffff",
    text: dark ? "#f1f1f1" : "#0f0f0f",
    secondary: dark ? "#aaaaaa" : "#606060",
    divider: dark ? "rgba(255,255,255,0.1)" : "rgba(0,0,0,0.08)",
    pressed: dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.05)",
  };
}

export function ListPage({ children }: { children: ReactNode }) {
  const c = useListColors();
  return (
    <ScrollView
      style={{ backgroundColor: c.background }}
      contentContainerStyle={styles.page}
    >
      {children}
    </ScrollView>
  );
}

export function ListSection({
  title,
  footer,
  children,
}: {
  title?: string;
  footer?: string;
  children: ReactNode;
}) {
  const c = useListColors();
  return (
    <View style={[styles.section, { borderBottomColor: c.divider }]}>
      {title ? (
        <Text style={[styles.sectionTitle, { color: ACCENT }]}>{title}</Text>
      ) : null}
      {children}
      {footer ? (
        <Text style={[styles.footer, { color: c.secondary }]}>{footer}</Text>
      ) : null}
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  icon,
  onPress,
  right,
  disabled,
}: {
  title: string;
  subtitle?: string;
  icon?: SFSymbol;
  onPress?: () => void;
  right?: ReactNode;
  disabled?: boolean;
}) {
  const c = useListColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      android_ripple={{ color: c.pressed }}
      style={[styles.row, disabled && styles.disabled]}
    >
      {icon ? <Sym name={icon} size={24} tintColor={c.secondary} /> : null}
      <View style={styles.rowText}>
        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
        {subtitle ? (
          <Text style={[styles.subtitle, { color: c.secondary }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
    </Pressable>
  );
}

export function ListSwitch({
  title,
  value,
  onValueChange,
  disabled,
  icon,
}: {
  title: string;
  value: boolean;
  onValueChange: (on: boolean) => void;
  disabled?: boolean;
  icon?: SFSymbol;
}) {
  return (
    <ListRow
      title={title}
      icon={icon}
      disabled={disabled}
      onPress={() => onValueChange(!value)}
      right={
        <Switch
          value={value}
          onValueChange={onValueChange}
          disabled={disabled}
          trackColor={{ true: ACCENT }}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  page: { paddingBottom: 120 },
  section: { paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    paddingHorizontal: 72,
    paddingTop: 16,
    paddingBottom: 4,
  },
  footer: { fontSize: 13, paddingHorizontal: 72, paddingBottom: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 24,
    paddingHorizontal: 24,
    minHeight: 56,
    paddingVertical: 10,
  },
  rowText: { flex: 1 },
  title: { fontSize: 16 },
  subtitle: { fontSize: 14, marginTop: 2 },
  disabled: { opacity: 0.5 },
});
