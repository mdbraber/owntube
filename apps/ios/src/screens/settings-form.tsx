import {
  Button,
  Form,
  Host,
  LabeledContent,
  Section,
  Text,
  TextField,
  Toggle,
} from "@expo/ui/swift-ui";
import {
  autocorrectionDisabled,
  disabled,
  foregroundStyle,
  keyboardType,
  onSubmit,
  submitLabel,
  textInputAutocapitalization,
} from "@expo/ui/swift-ui/modifiers";
import Constants from "expo-constants";
import { PlatformColor, StyleSheet, View } from "react-native";
import { useAppSettings } from "@/lib/app-settings";

/** Settings on iPhone and iPad: a native SwiftUI form (Android: settings-form.android.tsx). */
export function SettingsForm() {
  const {
    account,
    address,
    setAddress,
    checking,
    connect,
    setAutoplayNext,
    serverUrl,
    customServer,
    useBuiltInServer,
    openWeb,
  } = useAppSettings();
  return (
    <>
      {/* iPad: a readable column on the grouped background, as Settings. */}
      <View style={readable.page}>
        <Host style={readable.column}>
          <Form>
            <Section
              title="Server"
              footer={
                <Text
                  modifiers={[
                    foregroundStyle({
                      type: "hierarchical",
                      style: "secondary",
                    }),
                  ]}
                >
                  The OwnTube server this app opens: the address you use in a
                  browser.
                </Text>
              }
            >
              <LabeledContent label="Address">
                <Text>{serverUrl.replace(/^https?:\/\//, "")}</Text>
              </LabeledContent>
              <TextField
                placeholder="Another server, e.g. owntube.example.org"
                onTextChange={setAddress}
                modifiers={[
                  keyboardType("url"),
                  textInputAutocapitalization("never"),
                  autocorrectionDisabled(true),
                  submitLabel("go"),
                  onSubmit(() => void connect()),
                ]}
              />
              <Button
                label={checking ? "Checking…" : "Switch server"}
                onPress={() => void connect()}
                modifiers={[disabled(checking || !address.trim())]}
              />
              {customServer ? (
                <Button
                  label="Use the app's own server"
                  onPress={useBuiltInServer}
                />
              ) : null}
            </Section>

            <Section
              title="Playback"
              footer={
                account === null ? (
                  <Text
                    modifiers={[
                      foregroundStyle({
                        type: "hierarchical",
                        style: "secondary",
                      }),
                    ]}
                  >
                    Sign in to change playback settings.
                  </Text>
                ) : undefined
              }
            >
              <Toggle
                label="Autoplay next"
                systemImage="forward.end"
                isOn={account?.autoplayNext ?? true}
                onIsOnChange={(on) => void setAutoplayNext(on)}
                modifiers={[disabled(!account)]}
              />
            </Section>

            <Section title="Account">
              {account ? (
                <LabeledContent label="Signed in as">
                  <Text>{account.email}</Text>
                </LabeledContent>
              ) : (
                <Button
                  label="Sign in"
                  onPress={() => openWeb("/login", "Sign in")}
                />
              )}
              <Button
                label="All settings"
                systemImage="gearshape"
                onPress={() => openWeb("/settings", "All settings")}
              />
            </Section>

            <Section title="About">
              <LabeledContent label="Version">
                <Text>{Constants.expoConfig?.version ?? "–"}</Text>
              </LabeledContent>
            </Section>
          </Form>
        </Host>
      </View>
    </>
  );
}

const readable = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: "center",
    backgroundColor: PlatformColor("systemGroupedBackground"),
  },
  column: { flex: 1, width: "100%", maxWidth: 720 },
});
