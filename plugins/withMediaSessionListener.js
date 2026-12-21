const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const LISTENER_SERVICE_KT = (pkg) => `package ${pkg}.mediasession

import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class MediaNotificationListenerService : NotificationListenerService() {
    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        // Necessário apenas para autorizar MediaSessionManager.getActiveSessions
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        // no-op
    }
}
`;

const MODULE_KT = (pkg) => `package ${pkg}.mediasession

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.media.MediaMetadata
import android.media.session.MediaController
import android.media.session.MediaSessionManager
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule

class MusicpostrMediaSessionModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "MusicpostrMediaSession"

    private val mainHandler = Handler(Looper.getMainLooper())
    private var isMonitoring = false
    private var activeSessionsListener: MediaSessionManager.OnActiveSessionsChangedListener? = null
    private val controllerCallbacks = mutableMapOf<MediaController, MediaController.Callback>()
    private var lastEmittedSignature: String? = null

    private fun isNotificationListenerEnabled(): Boolean {
        val enabledListeners = Settings.Secure.getString(
            reactContext.contentResolver,
            "enabled_notification_listeners"
        ) ?: return false
        val pkgName = reactContext.packageName
        return enabledListeners.contains(pkgName)
    }

    // Lista estrita de aplicativos de streaming de música permitidos.
    // Por segurança e privacidade, áudios locais, gravadores, mensageiros e outros apps são sempre ignorados.
    private val allowedStreamingApps: Map<String, String> = mapOf(
        "com.spotify.music" to "Spotify",
        "com.spotify.lite" to "Spotify",
        "com.google.android.apps.youtube.music" to "YouTube Music",
        "com.apple.android.music" to "Apple Music",
        "deezer.android.app" to "Deezer",
        "com.amazon.mp3" to "Amazon Music",
        "com.aspiro.tidal" to "Tidal",
        "com.soundcloud.android" to "SoundCloud",
        "com.qobuz.music" to "Qobuz"
    )

    private fun resolveAllowedStreamingApp(packageName: String?): String? {
        if (packageName.isNullOrBlank()) return null
        return allowedStreamingApps[packageName]
    }

    private fun buildTrackMapFromControllers(controllers: List<MediaController>): WritableMap? {
        // Filtra exclusivamente sessões de apps de streaming de música autorizados
        val streamingControllers = controllers.filter { c ->
            resolveAllowedStreamingApp(c.packageName) != null && c.metadata != null
        }

        val activeController =
            streamingControllers.firstOrNull { c ->
                c.playbackState?.state == PlaybackState.STATE_PLAYING
            } ?: streamingControllers.firstOrNull()

        val meta = activeController?.metadata
        val sourceAppName = resolveAllowedStreamingApp(activeController?.packageName)
        if (activeController == null || meta == null || sourceAppName == null) {
            return null
        }

        val rawTitle = meta.getString(MediaMetadata.METADATA_KEY_TITLE)
            ?: meta.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
            ?: ""
        val rawArtist = meta.getString(MediaMetadata.METADATA_KEY_ARTIST)
            ?: meta.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
            ?: meta.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)
            ?: ""
        val album = (meta.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: "").trim()

        // Remove sufixo " - Topic" que o YouTube Music adiciona em alguns canais de artistas
        val cleanArtist = rawArtist.trim().replace(Regex("\\s+-\\s+Topic$", RegexOption.IGNORE_CASE), "").trim()
        val cleanTitle = rawTitle.trim()

        if (cleanTitle.isBlank()) {
            return null
        }

        // Captura URL remota oficial da capa e duração diretamente da MediaSession quando o player fornece
        val rawArtUri = meta.getString(MediaMetadata.METADATA_KEY_ALBUM_ART_URI)
            ?: meta.getString(MediaMetadata.METADATA_KEY_ART_URI)
            ?: meta.getString(MediaMetadata.METADATA_KEY_DISPLAY_ICON_URI)
            ?: ""
        val artworkUrl = if (rawArtUri.startsWith("http://") || rawArtUri.startsWith("https://")) {
            rawArtUri.trim()
        } else {
            ""
        }

        val durationMs = meta.getLong(MediaMetadata.METADATA_KEY_DURATION)
        val durationSec = if (durationMs > 0L) (durationMs / 1000L).toInt() else 0

        val isPlaying = activeController.playbackState?.state == PlaybackState.STATE_PLAYING
        return Arguments.createMap().apply {
            putBoolean("needsPermission", false)
            putString("trackTitle", cleanTitle)
            putString("artistName", cleanArtist)
            putString("albumTitle", album)
            if (artworkUrl.isNotEmpty()) {
                putString("artworkUrl", artworkUrl)
            }
            if (durationSec > 0) {
                putInt("durationSec", durationSec)
            }
            putString("sourceApp", sourceAppName)
            putBoolean("isPlaying", isPlaying)
        }
    }

    private fun emitCurrentTrackIfChanged(controllers: List<MediaController>) {
        if (!reactContext.hasActiveReactInstance()) return
        val trackMap = buildTrackMapFromControllers(controllers)
        if (trackMap == null) {
            if (lastEmittedSignature != null && lastEmittedSignature != "__STOPPED__") {
                lastEmittedSignature = "__STOPPED__"
                try {
                    val stoppedMap = Arguments.createMap().apply {
                        putBoolean("needsPermission", false)
                        putBoolean("isPlaying", false)
                    }
                    reactContext
                        .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                        .emit("MusicpostrNowPlayingChanged", stoppedMap)
                } catch (_: Exception) {
                    // ignore
                }
            }
            return
        }
        val signature = listOf(
            trackMap.getString("trackTitle") ?: "",
            trackMap.getString("artistName") ?: "",
            trackMap.getString("albumTitle") ?: "",
            trackMap.getString("artworkUrl") ?: "",
            trackMap.getString("sourceApp") ?: "",
            trackMap.getBoolean("isPlaying").toString()
        ).joinToString("|")

        if (signature == lastEmittedSignature) return
        lastEmittedSignature = signature

        try {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit("MusicpostrNowPlayingChanged", trackMap)
        } catch (_: Exception) {
            // ignore if JS bridge is not ready
        }
    }

    private fun unregisterControllerCallbacks() {
        for ((controller, cb) in controllerCallbacks) {
            try {
                controller.unregisterCallback(cb)
            } catch (_: Exception) {
                // ignore
            }
        }
        controllerCallbacks.clear()
    }

    private fun attachCallbacksToControllers(controllers: List<MediaController>) {
        unregisterControllerCallbacks()
        val streamingControllers = controllers.filter { c ->
            resolveAllowedStreamingApp(c.packageName) != null
        }
        for (controller in streamingControllers) {
            val cb = object : MediaController.Callback() {
                override fun onMetadataChanged(metadata: MediaMetadata?) {
                    emitCurrentTrackIfChanged(streamingControllers)
                }

                override fun onPlaybackStateChanged(state: PlaybackState?) {
                    emitCurrentTrackIfChanged(streamingControllers)
                }
            }
            try {
                controller.registerCallback(cb, mainHandler)
                controllerCallbacks[controller] = cb
            } catch (_: Exception) {
                // ignore
            }
        }
        emitCurrentTrackIfChanged(streamingControllers)
    }

    @ReactMethod
    fun addListener(eventName: String) {
        // Necessário para NativeEventEmitter no React Native
    }

    @ReactMethod
    fun removeListeners(count: Int) {
        // Necessário para NativeEventEmitter no React Native
    }

    @ReactMethod
    fun startListening(promise: Promise) {
        if (!isNotificationListenerEnabled()) {
            promise.resolve(false)
            return
        }
        mainHandler.post {
            try {
                val manager = reactContext.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
                if (manager == null) {
                    promise.resolve(false)
                    return@post
                }
                val componentName = ComponentName(reactContext, MediaNotificationListenerService::class.java)

                if (!isMonitoring) {
                    val listener = MediaSessionManager.OnActiveSessionsChangedListener { controllers ->
                        attachCallbacksToControllers(controllers ?: emptyList())
                    }
                    manager.addOnActiveSessionsChangedListener(listener, componentName, mainHandler)
                    activeSessionsListener = listener
                    isMonitoring = true
                }

                lastEmittedSignature = null
                val currentControllers = manager.getActiveSessions(componentName) ?: emptyList()
                attachCallbacksToControllers(currentControllers)
                promise.resolve(true)
            } catch (_: SecurityException) {
                promise.resolve(false)
            } catch (e: Exception) {
                promise.reject("START_LISTENING_ERROR", e.message, e)
            }
        }
    }

    @ReactMethod
    fun stopListening(promise: Promise) {
        mainHandler.post {
            try {
                val manager = reactContext.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
                activeSessionsListener?.let { listener ->
                    manager?.removeOnActiveSessionsChangedListener(listener)
                }
                activeSessionsListener = null
                isMonitoring = false
                lastEmittedSignature = null
                unregisterControllerCallbacks()
                promise.resolve(true)
            } catch (_: Exception) {
                promise.resolve(false)
            }
        }
    }

    override fun invalidate() {
        mainHandler.post {
            try {
                val manager = reactContext.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
                activeSessionsListener?.let { listener ->
                    manager?.removeOnActiveSessionsChangedListener(listener)
                }
                activeSessionsListener = null
                isMonitoring = false
                unregisterControllerCallbacks()
            } catch (_: Exception) {
                // ignore
            }
        }
        super.invalidate()
    }

    @ReactMethod
    fun hasNotificationAccess(promise: Promise) {
        promise.resolve(isNotificationListenerEnabled())
    }

    @ReactMethod
    fun openNotificationAccessSettings(promise: Promise) {
        try {
            val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("OPEN_SETTINGS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun getCurrentPlayingTrack(promise: Promise) {
        if (!isNotificationListenerEnabled()) {
            val map = Arguments.createMap().apply {
                putBoolean("needsPermission", true)
            }
            promise.resolve(map)
            return
        }

        try {
            val manager = reactContext.getSystemService(Context.MEDIA_SESSION_SERVICE) as? MediaSessionManager
            if (manager == null) {
                promise.resolve(null)
                return
            }

            val componentName = ComponentName(reactContext, MediaNotificationListenerService::class.java)
            val controllers: List<MediaController> = manager.getActiveSessions(componentName) ?: emptyList()

            val result = buildTrackMapFromControllers(controllers)
            promise.resolve(result)
        } catch (e: SecurityException) {
            val map = Arguments.createMap().apply {
                putBoolean("needsPermission", true)
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("MEDIA_SESSION_ERROR", e.message, e)
        }
    }
}
`;

const PACKAGE_KT = (pkg) => `package ${pkg}.mediasession

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class MusicpostrMediaSessionPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(MusicpostrMediaSessionModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
`;

function withMediaSessionListener(config) {
  const androidPackage = config.android?.package || 'com.musicpostr.mobile';

  // 1. Registra o NotificationListenerService no AndroidManifest.xml
  config = withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (!app) return mod;

    app.service = app.service || [];
    const serviceName = `${androidPackage}.mediasession.MediaNotificationListenerService`;
    const exists = app.service.some((s) => s.$?.['android:name'] === serviceName);

    if (!exists) {
      app.service.push({
        $: {
          'android:name': serviceName,
          'android:label': 'Musicpostr Now Playing',
          'android:permission': 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
          'android:exported': 'true',
        },
        'intent-filter': [
          {
            action: [
              {
                $: {
                  'android:name': 'android.service.notification.NotificationListenerService',
                },
              },
            ],
          },
        ],
      });
    }
    return mod;
  });

  // 2. Gera os arquivos Kotlin do módulo nativo na pasta android/ durante o prebuild/EAS Build
  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const pkgPath = androidPackage.replace(/\./g, path.sep);
      const targetDir = path.join(
        mod.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        pkgPath,
        'mediasession'
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(
        path.join(targetDir, 'MediaNotificationListenerService.kt'),
        LISTENER_SERVICE_KT(androidPackage),
        'utf8'
      );
      fs.writeFileSync(
        path.join(targetDir, 'MusicpostrMediaSessionModule.kt'),
        MODULE_KT(androidPackage),
        'utf8'
      );
      fs.writeFileSync(
        path.join(targetDir, 'MusicpostrMediaSessionPackage.kt'),
        PACKAGE_KT(androidPackage),
        'utf8'
      );
      return mod;
    },
  ]);

  // 3. Registra o MusicpostrMediaSessionPackage no MainApplication.kt
  config = withMainApplication(config, (mod) => {
    let contents = mod.modResults.contents;
    const importLine = `import ${androidPackage}.mediasession.MusicpostrMediaSessionPackage`;
    if (!contents.includes(importLine)) {
      contents = contents.replace(
        /package\s+[\w.]+\s*\n/,
        (match) => `${match}${importLine}\n`
      );
    }
    if (!contents.includes('MusicpostrMediaSessionPackage()')) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n              add(MusicpostrMediaSessionPackage())`
      );
    }
    mod.modResults.contents = contents;
    return mod;
  });

  return config;
}

module.exports = withMediaSessionListener;
