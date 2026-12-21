const {
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const ICON_VARIANTS = [
  { key: 'gold', file: 'icon-gold.png', alias: 'MainActivityGold', drawable: 'ic_launcher_gold' },
  { key: 'neon', file: 'icon-neon.png', alias: 'MainActivityNeon', drawable: 'ic_launcher_neon' },
  { key: 'minimal', file: 'icon-minimal.png', alias: 'MainActivityMinimal', drawable: 'ic_launcher_minimal' },
  { key: 'christmas', file: 'icon-christmas.png', alias: 'MainActivityChristmas', drawable: 'ic_launcher_christmas' },
  { key: 'halloween', file: 'icon-halloween.png', alias: 'MainActivityHalloween', drawable: 'ic_launcher_halloween' },
  { key: 'grammy', file: 'icon-grammy.png', alias: 'MainActivityGrammy', drawable: 'ic_launcher_grammy' },
  { key: 'vma', file: 'icon-vma.png', alias: 'MainActivityVma', drawable: 'ic_launcher_vma' },
  { key: 'retro', file: 'icon-retro.png', alias: 'MainActivityRetro', drawable: 'ic_launcher_retro' },
  { key: 'urban', file: 'icon-urban.png', alias: 'MainActivityUrban', drawable: 'ic_launcher_urban' },
  { key: 'space', file: 'icon-space.png', alias: 'MainActivitySpace', drawable: 'ic_launcher_space' },
  { key: 'billboard', file: 'icon-billboard.png', alias: 'MainActivityBillboard', drawable: 'ic_launcher_billboard' },
  { key: 'ama', file: 'icon-ama.png', alias: 'MainActivityAma', drawable: 'ic_launcher_ama' },
  { key: 'bet', file: 'icon-bet.png', alias: 'MainActivityBet', drawable: 'ic_launcher_bet' },
  { key: 'mama', file: 'icon-mama.png', alias: 'MainActivityMama', drawable: 'ic_launcher_mama' },
  { key: 'melon', file: 'icon-melon.png', alias: 'MainActivityMelon', drawable: 'ic_launcher_melon' },
  { key: 'pride', file: 'icon-pride.png', alias: 'MainActivityPride', drawable: 'ic_launcher_pride' },
  { key: 'jukebox', file: 'icon-jukebox.png', alias: 'MainActivityJukebox', drawable: 'ic_launcher_jukebox' },
  { key: 'cd', file: 'icon-cd.png', alias: 'MainActivityCd', drawable: 'ic_launcher_cd' },
  { key: 'vinyl', file: 'icon-vinyl.png', alias: 'MainActivityVinyl', drawable: 'ic_launcher_vinyl' },
];

const APP_ICON_MODULE_KT = (pkg) => `package ${pkg}.appicon

import android.content.ComponentName
import android.content.pm.PackageManager
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class MusicpostrAppIconModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "MusicpostrAppIcon"

    private val aliasMap = mapOf(
        "classic" to "${pkg}.MainActivityClassic",
        "gold" to "${pkg}.MainActivityGold",
        "neon" to "${pkg}.MainActivityNeon",
        "minimal" to "${pkg}.MainActivityMinimal",
        "christmas" to "${pkg}.MainActivityChristmas",
        "halloween" to "${pkg}.MainActivityHalloween",
        "grammy" to "${pkg}.MainActivityGrammy",
        "vma" to "${pkg}.MainActivityVma",
        "retro" to "${pkg}.MainActivityRetro",
        "urban" to "${pkg}.MainActivityUrban",
        "space" to "${pkg}.MainActivitySpace",
        "billboard" to "${pkg}.MainActivityBillboard",
        "ama" to "${pkg}.MainActivityAma",
        "bet" to "${pkg}.MainActivityBet",
        "mama" to "${pkg}.MainActivityMama",
        "melon" to "${pkg}.MainActivityMelon",
        "pride" to "${pkg}.MainActivityPride",
        "jukebox" to "${pkg}.MainActivityJukebox",
        "cd" to "${pkg}.MainActivityCd",
        "vinyl" to "${pkg}.MainActivityVinyl"
    )

    @ReactMethod
    fun setAppIcon(variant: String, promise: Promise) {
        try {
            val targetClass = aliasMap[variant] ?: aliasMap["classic"]!!
            val pm = reactContext.packageManager
            val pkgName = reactContext.packageName

            // Ativa primeiro o alias alvo para o launcher nunca ficar sem ícone ativo
            pm.setComponentEnabledSetting(
                ComponentName(pkgName, targetClass),
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                PackageManager.DONT_KILL_APP
            )

            for ((_, cls) in aliasMap) {
                if (cls != targetClass) {
                    pm.setComponentEnabledSetting(
                        ComponentName(pkgName, cls),
                        PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                        PackageManager.DONT_KILL_APP
                    )
                }
            }
            promise.resolve(variant)
        } catch (e: Exception) {
            promise.reject("APP_ICON_ERROR", e.message, e)
        }
    }
}
`;

const APP_ICON_PACKAGE_KT = (pkg) => `package ${pkg}.appicon

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class MusicpostrAppIconPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(MusicpostrAppIconModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
`;

function withAlternateAppIcons(config) {
  const androidPackage = config.android?.package || 'com.musicpostr.mobile';

  // 1. Move o intent-filter LAUNCHER da MainActivity para .MainActivityClassic e adiciona os <activity-alias>
  config = withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (!app) return mod;

    // Remove o intent-filter MAIN/LAUNCHER da MainActivity (ela permanece sempre ativa como targetActivity)
    const mainActivity = (app.activity || []).find(
      (a) => a.$?.['android:name'] === '.MainActivity'
    );
    if (mainActivity && Array.isArray(mainActivity['intent-filter'])) {
      mainActivity['intent-filter'] = mainActivity['intent-filter'].filter((filter) => {
        const hasMain = (filter.action || []).some(
          (act) => act.$?.['android:name'] === 'android.intent.action.MAIN'
        );
        const hasLauncher = (filter.category || []).some(
          (cat) => cat.$?.['android:name'] === 'android.intent.category.LAUNCHER'
        );
        return !(hasMain && hasLauncher);
      });
    }

    app['activity-alias'] = app['activity-alias'] || [];

    // Alias padrão (Clássico) ativado por padrão
    const classicExists = app['activity-alias'].some(
      (a) => a.$?.['android:name'] === '.MainActivityClassic'
    );
    if (!classicExists) {
      app['activity-alias'].push({
        $: {
          'android:name': '.MainActivityClassic',
          'android:enabled': 'true',
          'android:exported': 'true',
          'android:icon': '@mipmap/ic_launcher',
          'android:roundIcon': '@mipmap/ic_launcher_round',
          'android:targetActivity': '.MainActivity',
        },
        'intent-filter': [
          {
            action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
            category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
          },
        ],
      });
    }

    for (const v of ICON_VARIANTS) {
      const aliasName = `.${v.alias}`;
      const exists = app['activity-alias'].some((a) => a.$?.['android:name'] === aliasName);
      if (!exists) {
        app['activity-alias'].push({
          $: {
            'android:name': aliasName,
            'android:enabled': 'false',
            'android:exported': 'true',
            'android:icon': `@mipmap/${v.drawable}`,
            'android:roundIcon': `@mipmap/${v.drawable}`,
            'android:targetActivity': '.MainActivity',
          },
          'intent-filter': [
            {
              action: [{ $: { 'android:name': 'android.intent.action.MAIN' } }],
              category: [{ $: { 'android:name': 'android.intent.category.LAUNCHER' } }],
            },
          ],
        });
      }
    }
    return mod;
  });

  // 2. Copia os ícones PNG para res/drawable/ e gera os arquivos Kotlin do módulo nativo
  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const projectRoot = mod.modRequest.projectRoot;
      const platformRoot = mod.modRequest.platformProjectRoot;

      const drawableDir = path.join(platformRoot, 'app', 'src', 'main', 'res', 'drawable');
      const mipmapAnydpiDir = path.join(platformRoot, 'app', 'src', 'main', 'res', 'mipmap-anydpi-v26');
      const mipmapXxhdpiDir = path.join(platformRoot, 'app', 'src', 'main', 'res', 'mipmap-xxhdpi');
      fs.mkdirSync(drawableDir, { recursive: true });
      fs.mkdirSync(mipmapAnydpiDir, { recursive: true });
      fs.mkdirSync(mipmapXxhdpiDir, { recursive: true });

      for (const v of ICON_VARIANTS) {
        const src = path.join(projectRoot, 'assets', 'app-icons', v.file);
        if (fs.existsSync(src)) {
          // 1. Copia PNG em alta resolução para drawable e mipmap-xxhdpi (fallback Android < 8)
          fs.copyFileSync(src, path.join(drawableDir, `${v.drawable}_img.png`));
          fs.copyFileSync(src, path.join(mipmapXxhdpiDir, `${v.drawable}.png`));

          // 2. Cria inset drawable (16.67% = mapeia exatamente os 72dp visíveis dentro do canvas 108dp do Adaptive Icon,
          // garantindo que o ícone alternativo ocupe 100% do tamanho igual ao ícone padrão sem encolher)
          const insetXml = `<?xml version="1.0" encoding="utf-8"?>
<inset xmlns:android="http://schemas.android.com/apk/res/android"
    android:drawable="@drawable/${v.drawable}_img"
    android:insetLeft="16.67%"
    android:insetTop="16.67%"
    android:insetRight="16.67%"
    android:insetBottom="16.67%" />
`;
          fs.writeFileSync(path.join(drawableDir, `${v.drawable}_fg.xml`), insetXml, 'utf8');

          // 3. Cria Adaptive Icon real em mipmap-anydpi-v26 (preenche 100% da máscara do launcher sem borda branca)
          const adaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/${v.drawable}_img" />
    <foreground android:drawable="@drawable/${v.drawable}_fg" />
</adaptive-icon>
`;
          fs.writeFileSync(path.join(mipmapAnydpiDir, `${v.drawable}.xml`), adaptiveXml, 'utf8');
        }
      }

      const pkgPath = androidPackage.replace(/\./g, path.sep);
      const targetDir = path.join(platformRoot, 'app', 'src', 'main', 'java', pkgPath, 'appicon');
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(
        path.join(targetDir, 'MusicpostrAppIconModule.kt'),
        APP_ICON_MODULE_KT(androidPackage),
        'utf8'
      );
      fs.writeFileSync(
        path.join(targetDir, 'MusicpostrAppIconPackage.kt'),
        APP_ICON_PACKAGE_KT(androidPackage),
        'utf8'
      );
      return mod;
    },
  ]);

  // 3. Registra o MusicpostrAppIconPackage no MainApplication.kt
  config = withMainApplication(config, (mod) => {
    let contents = mod.modResults.contents;
    const importLine = `import ${androidPackage}.appicon.MusicpostrAppIconPackage`;
    if (!contents.includes(importLine)) {
      contents = contents.replace(
        /package\s+[\w.]+\s*\n/,
        (match) => `${match}${importLine}\n`
      );
    }
    if (!contents.includes('MusicpostrAppIconPackage()')) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n              add(MusicpostrAppIconPackage())`
      );
    }
    mod.modResults.contents = contents;
    return mod;
  });

  return config;
}

module.exports = withAlternateAppIcons;
