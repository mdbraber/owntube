import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openRow, SECTIONS } from "@/lib/library-rows";
import { ListPage, ListRow, ListSection } from "@/screens/android-list";

/** The Library tab's list on Android (iPhone and iPad: library-list.tsx). */
export function LibraryList() {
  const insets = useSafeAreaInsets();
  return (
    <ListPage>
      <View style={{ height: insets.top }} />
      {SECTIONS.map((section, index) => (
        <ListSection key={section.title ?? index} title={section.title}>
          {section.rows.map((row) => (
            <ListRow
              key={row.title}
              title={row.title}
              icon={row.icon}
              onPress={() => openRow(row)}
            />
          ))}
        </ListSection>
      ))}
    </ListPage>
  );
}
