package expo.modules.tvremote

import android.provider.Settings
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Play on TV while the app is in the background (Android TV): JS hands over
 * what the poll needs, and TvRemoteListenerService asks the server while the
 * app isn't in front (JS polls while it is).
 */
class TvRemoteListenerModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("TvRemoteListener")

    /** Starts listening (or stops, without a token). */
    Function("configure") { server: String, token: String?, deviceId: String, name: String, emulator: Boolean, scheme: String ->
      val context = appContext.reactContext ?: return@Function false
      if (server.isEmpty() || token.isNullOrEmpty()) {
        TvRemoteConfig.clear(context)
        TvRemoteListenerService.stop(context)
        return@Function false
      }
      TvRemoteConfig.save(context, TvRemoteConfig(server, token, deviceId, name, emulator, scheme))
      TvRemoteListenerService.start(context)
      true
    }

    /** The app is in front (JS polls) or not (the service does). */
    Function("setForeground") { foreground: Boolean ->
      TvRemoteListenerService.appInForeground = foreground
    }

    /** Whether Android lets the service open the app (Display over other apps). */
    Function("canOpenFromBackground") {
      val context = appContext.reactContext ?: return@Function false
      Settings.canDrawOverlays(context)
    }
  }
}
