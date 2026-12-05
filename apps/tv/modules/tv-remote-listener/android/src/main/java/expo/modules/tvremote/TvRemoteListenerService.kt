package expo.modules.tvremote

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.util.Log
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder

/**
 * Keeps asking the server for videos sent to this TV (`tvRemote.poll`, the
 * same call the app makes while in front) while the app is in the background,
 * and opens the app on one when it comes. Polling also keeps this TV listed
 * as on, so phones and browsers offer it.
 */
class TvRemoteListenerService : Service() {
  companion object {
    private const val TAG = "TvRemoteListener"
    private const val CHANNEL = "tv-remote"
    private const val NOTIFICATION_ID = 4711
    private const val POLL_MS = 4000L

    /** Set by the app: while it's in front, it polls itself. */
    @Volatile var appInForeground = false

    fun start(context: Context) {
      context.startForegroundService(Intent(context, TvRemoteListenerService::class.java))
    }

    fun stop(context: Context) {
      context.stopService(Intent(context, TvRemoteListenerService::class.java))
    }
  }

  @Volatile private var running = false
  private var worker: Thread? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    goForeground()
    if (worker == null) {
      running = true
      worker = Thread({ loop() }, TAG).apply {
        isDaemon = true
        start()
      }
    }
    return START_STICKY
  }

  override fun onDestroy() {
    running = false
    worker?.interrupt()
    worker = null
    super.onDestroy()
  }

  private fun goForeground() {
    val manager = getSystemService(NotificationManager::class.java)
    if (manager.getNotificationChannel(CHANNEL) == null) {
      manager.createNotificationChannel(
        NotificationChannel(CHANNEL, "Play on TV", NotificationManager.IMPORTANCE_MIN),
      )
    }
    val notification = Notification.Builder(this, CHANNEL)
      .setSmallIcon(applicationInfo.icon)
      .setContentTitle("Ready for Play on TV")
      .setOngoing(true)
      .build()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
      startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
    } else {
      startForeground(NOTIFICATION_ID, notification)
    }
  }

  private fun loop() {
    while (running) {
      try {
        if (!appInForeground) pollOnce()
      } catch (e: InterruptedException) {
        return
      } catch (e: Exception) {
        // Offline, or the server is restarting: try again next time.
        Log.d(TAG, "poll failed: ${e.message}")
      }
      try {
        Thread.sleep(POLL_MS)
      } catch (e: InterruptedException) {
        return
      }
    }
  }

  private fun pollOnce() {
    val config = TvRemoteConfig.load(this) ?: run {
      stopSelf()
      return
    }
    // tRPC over GET with superjson: input={"json":{…}}.
    val input = JSONObject().put(
      "json",
      JSONObject()
        .put("deviceId", config.deviceId)
        .put("name", config.name)
        .put("emulator", config.emulator),
    ).toString()
    val url = URL("${config.server}/api/trpc/tvRemote.poll?input=${URLEncoder.encode(input, "UTF-8")}")
    val connection = url.openConnection() as HttpURLConnection
    try {
      connection.connectTimeout = 5000
      connection.readTimeout = 10000
      connection.setRequestProperty("authorization", "Bearer ${config.token}")
      val status = connection.responseCode
      if (status == 401) {
        // Signed out elsewhere: stop until the app signs in again.
        TvRemoteConfig.clear(this)
        stopSelf()
        return
      }
      if (status != 200) return
      val body = connection.inputStream.bufferedReader().use { it.readText() }
      val command = JSONObject(body)
        .optJSONObject("result")
        ?.optJSONObject("data")
        ?.optJSONObject("json")
        ?.optJSONObject("command") ?: return
      val videoId = command.optString("videoId")
      if (videoId.isEmpty()) return
      val start = if (command.has("startSeconds") && !command.isNull("startSeconds")) {
        command.optInt("startSeconds")
      } else {
        null
      }
      open(config.scheme, videoId, start)
    } finally {
      connection.disconnect()
    }
  }

  /** Opens the app on the video, through its own deep link. */
  private fun open(scheme: String, videoId: String, startSeconds: Int?) {
    val link = buildString {
      append("$scheme://watch?v=${Uri.encode(videoId)}")
      if (startSeconds != null && startSeconds > 0) append("&t=$startSeconds")
    }
    Log.i(TAG, "opening $link")
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(link))
      .setPackage(packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    startActivity(intent)
  }
}
