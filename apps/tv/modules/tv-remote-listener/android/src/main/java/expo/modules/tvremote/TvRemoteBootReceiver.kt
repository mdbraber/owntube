package expo.modules.tvremote

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Listening again after the TV starts (or the app is updated), when signed in. */
class TvRemoteBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Intent.ACTION_BOOT_COMPLETED &&
      intent.action != Intent.ACTION_MY_PACKAGE_REPLACED
    ) {
      return
    }
    if (TvRemoteConfig.load(context) != null) TvRemoteListenerService.start(context)
  }
}
