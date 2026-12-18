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
import android.provider.Settings
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class MusicpostrMediaSessionModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "MusicpostrMediaSession"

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
                promise.resolve(null)
                return
            }

            val title = meta.getString(MediaMetadata.METADATA_KEY_TITLE)
                ?: meta.getString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE)
                ?: ""
            val artist = meta.getString(MediaMetadata.METADATA_KEY_ARTIST)
                ?: meta.getString(MediaMetadata.METADATA_KEY_ALBUM_ARTIST)
                ?: meta.getString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE)
                ?: ""
            val album = meta.getString(MediaMetadata.METADATA_KEY_ALBUM) ?: ""

            if (title.isBlank()) {
                promise.resolve(null)
                return
            }

            val isPlaying = activeController.playbackState?.state == PlaybackState.STATE_PLAYING
            val result = Arguments.createMap().apply {
                putBoolean("needsPermission", false)
                putString("trackTitle", title.trim())
                putString("artistName", artist.trim())
                putString("albumTitle", album.trim())
                putString("sourceApp", sourceAppName)
                putBoolean("isPlaying", isPlaying)
            }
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
