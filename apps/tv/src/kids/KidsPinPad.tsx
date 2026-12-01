import { useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { kidsColors } from "@/kids/kids-ui";
import { createStyles } from "@/lib/ui-scale";

/**
 * The parent PIN on a big D-pad keypad, over whatever is on screen. Four
 * digits submit themselves; `onSubmit` answers null when the PIN worked, else
 * what to show.
 */
export function KidsPinPad({
  title,
  subtitle,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle?: string;
  onSubmit: (pin: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pin.length !== 4 || busy) return;
    setBusy(true);
    onSubmit(pin)
      .then((message) => {
        if (message) {
          setError(message);
          setPin("");
        }
      })
      .catch(() => {
        setError("Something went wrong. Try again.");
        setPin("");
      })
      .finally(() => setBusy(false));
  }, [pin, busy, onSubmit]);

  const press = (d: string) => {
    setError(null);
    setPin((p) => (p.length < 4 ? p + d : p));
  };

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "×"];
  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <Text style={styles.title}>{title}</Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        <View style={styles.dots}>
          {[0, 1, 2, 3].map((i) => (
            <View
              key={i}
              style={[styles.dot, i < pin.length && styles.dotFilled]}
            />
          ))}
        </View>
        <Text style={styles.error}>{error ?? " "}</Text>
        <View style={styles.grid}>
          {keys.map((k, i) => (
            <Key
              key={k}
              label={k}
              hasTVPreferredFocus={i === 0}
              disabled={busy}
              onPress={() =>
                k === "⌫"
                  ? setPin((p) => p.slice(0, -1))
                  : k === "×"
                    ? onClose()
                    : press(k)
              }
            />
          ))}
        </View>
      </View>
    </View>
  );
}

function Key({
  label,
  onPress,
  disabled,
  hasTVPreferredFocus,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  hasTVPreferredFocus?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      hasTVPreferredFocus={hasTVPreferredFocus}
      disabled={disabled}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      accessibilityLabel={
        label === "⌫" ? "Delete" : label === "×" ? "Cancel" : label
      }
      style={[styles.key, focused && styles.keyFocused]}
    >
      <Text style={[styles.keyText, focused && styles.keyTextFocused]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = createStyles({
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15,23,42,0.72)",
    alignItems: "center",
    justifyContent: "center",
  },
  card: {
    backgroundColor: kidsColors.white,
    borderRadius: 40,
    paddingHorizontal: 48,
    paddingVertical: 36,
    alignItems: "center",
    width: 520,
  },
  title: { color: kidsColors.ink, fontSize: 32, fontWeight: "900" },
  subtitle: {
    color: kidsColors.sub,
    fontSize: 19,
    fontWeight: "700",
    marginTop: 6,
    textAlign: "center",
  },
  dots: { flexDirection: "row", gap: 18, marginTop: 24 },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#E2E8F0",
  },
  dotFilled: { backgroundColor: kidsColors.ink },
  error: {
    color: "#DC2626",
    fontWeight: "800",
    fontSize: 18,
    marginVertical: 10,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    width: 400,
    gap: 16,
    justifyContent: "center",
  },
  key: {
    width: 120,
    height: 76,
    borderRadius: 22,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 5,
    borderColor: "transparent",
  },
  keyFocused: { backgroundColor: kidsColors.blue, borderColor: kidsColors.ink },
  keyText: { color: kidsColors.ink, fontSize: 34, fontWeight: "900" },
  keyTextFocused: { color: kidsColors.white },
});
