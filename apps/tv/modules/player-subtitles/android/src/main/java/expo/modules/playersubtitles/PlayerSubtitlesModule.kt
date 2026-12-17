package expo.modules.playersubtitles

import android.view.View
import android.view.ViewGroup
import android.graphics.Color
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.SubtitleView
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Lifts captions off the bottom edge of the screen.
 *
 * expo-video draws captions with the SubtitleView inside its media3
 * PlayerView and has no prop for where they go. SubtitleView's own
 * bottomPaddingFraction only applies to cues without a position, and
 * YouTube's captions come with one (the last line), so they sit flush
 * against the bottom edge, where overscan can cut them off. Padding the
 * view itself shrinks the box every cue is placed in, positioned or not.
 */
class PlayerSubtitlesModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("PlayerSubtitles")

    AsyncFunction("setBottomPadding") { fraction: Float ->
      val root = appContext.currentActivity?.window?.decorView ?: return@AsyncFunction
      forEachSubtitleView(root) {
        val height = if (it.height > 0) it.height else root.height
        it.setPadding(it.paddingLeft, it.paddingTop, it.paddingRight, (height * fraction).toInt())
      }
    }.runOnQueue(Queues.MAIN)

    /**
     * The box behind caption text: "opaque", "translucent" or "none" (then an
     * outline keeps the text legible), in place of the system caption style,
     * which is opaque black by default. expo-video re-applies the system style
     * whenever a view is attached, shown or refocused, so the style is also
     * handed to it (SubtitleUtils.styleOverride, added by patches/expo-video).
     */
    AsyncFunction("setBackground") { background: String ->
      val style = CaptionStyleCompat(
        Color.WHITE,
        when (background) {
          "opaque" -> Color.BLACK
          "none" -> Color.TRANSPARENT
          else -> Color.argb(0x99, 0, 0, 0)
        },
        Color.TRANSPARENT,
        if (background == "none") CaptionStyleCompat.EDGE_TYPE_OUTLINE
        else CaptionStyleCompat.EDGE_TYPE_NONE,
        Color.BLACK,
        null,
      )
      // expo-video isn't on this module's compile path, hence reflection.
      runCatching {
        Class.forName("expo.modules.video.utils.SubtitleUtils")
          .getMethod("setStyleOverride", CaptionStyleCompat::class.java)
          .invoke(null, style)
      }
      val root = appContext.currentActivity?.window?.decorView ?: return@AsyncFunction
      forEachSubtitleView(root) { it.setStyle(style) }
    }.runOnQueue(Queues.MAIN)
  }

  private fun forEachSubtitleView(view: View, action: (SubtitleView) -> Unit) {
    if (view is SubtitleView) action(view)
    if (view is ViewGroup) {
      for (i in 0 until view.childCount) forEachSubtitleView(view.getChildAt(i), action)
    }
  }
}
