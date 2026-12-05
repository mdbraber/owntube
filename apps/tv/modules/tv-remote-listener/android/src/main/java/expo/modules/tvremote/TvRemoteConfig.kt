package expo.modules.tvremote

import android.content.Context

/** What the background poll needs, kept in the app's private preferences. */
data class TvRemoteConfig(
  val server: String,
  val token: String,
  val deviceId: String,
  val name: String,
  val emulator: Boolean,
  val scheme: String,
) {
  companion object {
    private const val PREFS = "owntube.tv-remote"

    fun save(context: Context, config: TvRemoteConfig) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
        .putString("server", config.server)
        .putString("token", config.token)
        .putString("deviceId", config.deviceId)
        .putString("name", config.name)
        .putBoolean("emulator", config.emulator)
        .putString("scheme", config.scheme)
        .apply()
    }

    fun load(context: Context): TvRemoteConfig? {
      val p = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      val server = p.getString("server", null) ?: return null
      val token = p.getString("token", null) ?: return null
      return TvRemoteConfig(
        server,
        token,
        p.getString("deviceId", null) ?: return null,
        p.getString("name", "TV") ?: "TV",
        p.getBoolean("emulator", false),
        p.getString("scheme", "owntube") ?: "owntube",
      )
    }

    fun clear(context: Context) {
      context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().clear().apply()
    }
  }
}
