import { Button, Host, Image, Label, List, Section } from "@expo/ui/swift-ui";
import {
  foregroundStyle,
  listSectionMargins,
} from "@expo/ui/swift-ui/modifiers";
import { PlatformColor, StyleSheet, View } from "react-native";
import { openRow, SECTIONS } from "@/lib/library-rows";
import { ACCENT } from "@/lib/theme";

/** The Library tab's list on iPhone and iPad: SwiftUI (Android: library-list.android.tsx). */
export function LibraryList() {
  return (
    <>
      {/* iPad: a readable column on the grouped background, as Settings. */}
      <View style={readable.page}>
        <Host style={readable.column}>
          <List>
            {SECTIONS.map((section, index) => (
              <Section
                key={section.title ?? index}
                title={section.title}
                // Without a navigation bar, the first section needn't keep
                // the grouped list's room above it.
                modifiers={
                  index === 0
                    ? [listSectionMargins({ edges: "top", length: 8 })]
                    : undefined
                }
              >
                {section.rows.map((row) => (
                  <Button
                    key={row.title}
                    // Settings-style rows: label text in the primary colour,
                    // only the icon in the accent.
                    modifiers={[
                      foregroundStyle({
                        type: "hierarchical",
                        style: "primary",
                      }),
                    ]}
                    onPress={() => openRow(row)}
                  >
                    <Label
                      title={row.title}
                      icon={<Image systemName={row.icon} color={ACCENT} />}
                    />
                  </Button>
                ))}
              </Section>
            ))}
          </List>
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
