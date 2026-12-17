# PlayerSubtitlesModule sets this by reflection (patches/expo-video.patch adds it).
-keep class expo.modules.video.utils.SubtitleUtils {
    public static void setStyleOverride(androidx.media3.ui.CaptionStyleCompat);
}
