import Constants from "expo-constants";
import { ActivityIndicator, StyleSheet, TextInput, View } from "react-native";
import { useAppSettings } from "@/lib/app-settings";
import {
  ListPage,
  ListRow,
  ListSection,
  ListSwitch,
  useListColors,
} from "@/screens/android-list";

/** Settings on Android (iPhone and iPad: settings-form.tsx, SwiftUI). */
export function SettingsForm() {
  const s = useAppSettings();
  const c = useListColors();
  return (
    <ListPage>
      <ListSection
        title="Server"
        footer="The OwnTube server this app opens: the address you use in a browser."
      >
        <ListRow
          title="Address"
          subtitle={s.serverUrl.replace(/^https?:\/\//, "")}
          icon="dot.radiowaves.left.and.right"
        />
        <View style={styles.field}>
          <TextInput
            placeholder="Another server, e.g. owntube.example.org"
            placeholderTextColor={c.secondary}
            value={s.address}
            onChangeText={s.setAddress}
            keyboardType="url"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="go"
            onSubmitEditing={() => void s.connect()}
            style={[styles.input, { color: c.text, borderColor: c.divider }]}
          />
          {s.checking ? <ActivityIndicator /> : null}
        </View>
        <ListRow
          title="Switch server"
          disabled={s.checking || !s.address.trim()}
          onPress={() => void s.connect()}
        />
        {s.customServer ? (
          <ListRow
            title="Use the app's own server"
            onPress={s.useBuiltInServer}
          />
        ) : null}
      </ListSection>
      <ListSection
        title="Playback"
        footer={
          s.account === null
            ? "Sign in to change playback settings."
            : undefined
        }
      >
        <ListSwitch
          title="Autoplay next"
          icon="forward.end"
          value={s.account?.autoplayNext ?? true}
          onValueChange={(on) => void s.setAutoplayNext(on)}
          disabled={!s.account}
        />
      </ListSection>
      <ListSection title="Account">
        {s.account ? (
          <ListRow title="Signed in as" subtitle={s.account.email} />
        ) : (
          <ListRow
            title="Sign in"
            onPress={() => s.openWeb("/login", "Sign in")}
          />
        )}
        <ListRow
          title="All settings"
          icon="gearshape"
          onPress={() => s.openWeb("/settings", "All settings")}
        />
      </ListSection>
      <ListSection title="About">
        <ListRow
          title="Version"
          subtitle={Constants.expoConfig?.version ?? "–"}
        />
      </ListSection>
    </ListPage>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingLeft: 72,
    paddingRight: 24,
    paddingVertical: 6,
  },
  input: {
    flex: 1,
    fontSize: 16,
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
});
