import { useEffect, useState } from "react";
import { Text } from "react-native";
import { type AvailableUpdate, checkForUpdate } from "@/lib/app-version";
import { createStyles } from "@/lib/ui-scale";
import { colors, fontSize } from "@/theme";

/**
 * "Update available" for the Kids and Music apps, which have no Settings
 * screen (the main app shows it under Settings → About). Nothing when this
 * build is the newest published for its channel.
 */
export function UpdateNotice() {
  const [update, setUpdate] = useState<AvailableUpdate | null>(null);
  useEffect(() => {
    void checkForUpdate().then(setUpdate);
  }, []);
  if (!update) return null;
  return (
    <Text style={styles.update}>
      Update available: {update.version}. Install it from {update.apkUrl}
    </Text>
  );
}

const styles = createStyles({
  update: { color: colors.brand, fontSize: fontSize.sm },
});
