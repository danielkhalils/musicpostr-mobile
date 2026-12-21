const {
  withAndroidManifest,
  withAppBuildGradle,
  withDangerousMod,
  withMainApplication,
} = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const BILLING_MODULE_KT = (pkg) => `package ${pkg}.billing

import android.app.Activity
import android.os.Handler
import android.os.Looper
import com.android.billingclient.api.AcknowledgePurchaseParams
import com.android.billingclient.api.BillingClient
import com.android.billingclient.api.BillingClientStateListener
import com.android.billingclient.api.BillingFlowParams
import com.android.billingclient.api.BillingResult
import com.android.billingclient.api.PendingPurchasesParams
import com.android.billingclient.api.ProductDetails
import com.android.billingclient.api.Purchase
import com.android.billingclient.api.PurchasesUpdatedListener
import com.android.billingclient.api.QueryProductDetailsParams
import com.android.billingclient.api.QueryPurchasesParams
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class MusicpostrBillingModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext), PurchasesUpdatedListener {

    override fun getName(): String = "MusicpostrBilling"

    private val mainHandler = Handler(Looper.getMainLooper())
    private var billingClient: BillingClient? = null
    private var pendingPurchasePromise: Promise? = null
    private var cachedProductDetails: ProductDetails? = null
    private var cachedOfferToken: String? = null

    private fun ensureConnected(onReady: (BillingClient) -> Unit, onError: (String) -> Unit) {
        mainHandler.post {
            val existing = billingClient
            if (existing != null && existing.isReady) {
                onReady(existing)
                return@post
            }

            val pendingParams = PendingPurchasesParams.newBuilder()
                .enableOneTimeProducts()
                .build()
            val client = BillingClient.newBuilder(reactContext)
                .setListener(this)
                .enablePendingPurchases(pendingParams)
                .build()
            billingClient = client

            client.startConnection(object : BillingClientStateListener {
                override fun onBillingSetupFinished(billingResult: BillingResult) {
                    if (billingResult.responseCode == BillingClient.BillingResponseCode.OK) {
                        onReady(client)
                    } else {
                        onError("Google Play Billing indisponível (código \${billingResult.responseCode}): \${billingResult.debugMessage}")
                    }
                }

                override fun onBillingServiceDisconnected() {
                    // Será reconectado automaticamente na próxima chamada
                }
            })
        }
    }

    private fun pickBestSubscriptionOffer(details: ProductDetails): Pair<String, String>? {
        val offers = details.subscriptionOfferDetails ?: return null
        if (offers.isEmpty()) return null
        val selected = offers.firstOrNull { offer ->
            offer.pricingPhases.pricingPhaseList.any { it.priceAmountMicros > 0L }
        } ?: offers.first()

        val pricingPhase = selected.pricingPhases.pricingPhaseList.lastOrNull {
            it.priceAmountMicros > 0L
        } ?: selected.pricingPhases.pricingPhaseList.firstOrNull()

        val formattedPrice = pricingPhase?.formattedPrice ?: ""
        return Pair(selected.offerToken, formattedPrice)
    }

    private fun acknowledgeIfNeeded(client: BillingClient, purchase: Purchase, onDone: (Boolean) -> Unit) {
        if (purchase.isAcknowledged) {
            onDone(true)
            return
        }
        val ackParams = AcknowledgePurchaseParams.newBuilder()
            .setPurchaseToken(purchase.purchaseToken)
            .build()
        client.acknowledgePurchase(ackParams) { result ->
            onDone(result.responseCode == BillingClient.BillingResponseCode.OK)
        }
    }

    @ReactMethod
    fun getSubscriptionDetails(productId: String, promise: Promise) {
        ensureConnected(
            onReady = { client ->
                val productList = listOf(
                    QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(productId)
                        .setProductType(BillingClient.ProductType.SUBS)
                        .build()
                )
                val params = QueryProductDetailsParams.newBuilder()
                    .setProductList(productList)
                    .build()

                client.queryProductDetailsAsync(params) { billingResult, productDetailsList ->
                    if (billingResult.responseCode != BillingClient.BillingResponseCode.OK) {
                        promise.reject("BILLING_QUERY_ERROR", billingResult.debugMessage)
                        return@queryProductDetailsAsync
                    }
                    val details = productDetailsList.firstOrNull()
                    if (details == null) {
                        promise.reject(
                            "SUBSCRIPTION_NOT_FOUND",
                            "Assinatura '\$productId' não encontrada ou inativa no Google Play Console."
                        )
                        return@queryProductDetailsAsync
                    }

                    val offerPair = pickBestSubscriptionOffer(details)
                    cachedProductDetails = details
                    cachedOfferToken = offerPair?.first

                    val map = Arguments.createMap().apply {
                        putString("productId", details.productId)
                        putString("title", details.title)
                        putString("description", details.description)
                        putString("formattedPrice", offerPair?.second ?: "")
                        putString("offerToken", offerPair?.first ?: "")
                    }
                    promise.resolve(map)
                }
            },
            onError = { msg -> promise.reject("BILLING_INIT_ERROR", msg) }
        )
    }

    @ReactMethod
    fun purchaseSubscription(productId: String, promise: Promise) {
        val activity: Activity? = currentActivity
        if (activity == null) {
            promise.reject("NO_ACTIVITY", "Tela do aplicativo indisponível para abrir o Google Play.")
            return
        }
        if (pendingPurchasePromise != null) {
            promise.reject("PURCHASE_IN_PROGRESS", "Já existe uma assinatura em andamento.")
            return
        }

        ensureConnected(
            onReady = { client ->
                val launchWithDetails: (ProductDetails) -> Unit = { details ->
                    val offerPair = pickBestSubscriptionOffer(details)
                    val offerToken = offerPair?.first
                    if (offerToken.isNullOrBlank()) {
                        promise.reject("NO_OFFER_TOKEN", "Nenhum plano base ativo encontrado para '\$productId'.")
                    } else {
                        val productDetailsParams = BillingFlowParams.ProductDetailsParams.newBuilder()
                            .setProductDetails(details)
                            .setOfferToken(offerToken)
                            .build()
                        val flowParams = BillingFlowParams.newBuilder()
                            .setProductDetailsParamsList(listOf(productDetailsParams))
                            .build()

                        pendingPurchasePromise = promise
                        val result = client.launchBillingFlow(activity, flowParams)
                        if (result.responseCode != BillingClient.BillingResponseCode.OK) {
                            pendingPurchasePromise = null
                            if (result.responseCode == BillingClient.BillingResponseCode.USER_CANCELED) {
                                promise.reject("USER_CANCELED", "Assinatura cancelada pelo usuário.")
                            } else {
                                promise.reject("BILLING_LAUNCH_ERROR", result.debugMessage)
                            }
                        }
                    }
                }

                val cached = cachedProductDetails
                if (cached != null && cached.productId == productId) {
                    launchWithDetails(cached)
                    return@ensureConnected
                }

                val productList = listOf(
                    QueryProductDetailsParams.Product.newBuilder()
                        .setProductId(productId)
                        .setProductType(BillingClient.ProductType.SUBS)
                        .build()
                )
                val params = QueryProductDetailsParams.newBuilder()
                    .setProductList(productList)
                    .build()

                client.queryProductDetailsAsync(params) { billingResult, productDetailsList ->
                    if (billingResult.responseCode != BillingClient.BillingResponseCode.OK) {
                        promise.reject("BILLING_QUERY_ERROR", billingResult.debugMessage)
                        return@queryProductDetailsAsync
                    }
                    val details = productDetailsList.firstOrNull()
                    if (details == null) {
                        promise.reject(
                            "SUBSCRIPTION_NOT_FOUND",
                            "Assinatura '\$productId' não encontrada no Google Play Console."
                        )
                        return@queryProductDetailsAsync
                    }
                    cachedProductDetails = details
                    mainHandler.post { launchWithDetails(details) }
                }
            },
            onError = { msg -> promise.reject("BILLING_INIT_ERROR", msg) }
        )
    }

    override fun onPurchasesUpdated(billingResult: BillingResult, purchases: MutableList<Purchase>?) {
        val promise = pendingPurchasePromise ?: return
        pendingPurchasePromise = null

        when (billingResult.responseCode) {
            BillingClient.BillingResponseCode.OK -> {
                val purchase = purchases?.firstOrNull {
                    it.purchaseState == Purchase.PurchaseState.PURCHASED
                }
                if (purchase == null) {
                    val pending = purchases?.firstOrNull {
                        it.purchaseState == Purchase.PurchaseState.PENDING
                    }
                    if (pending != null) {
                        promise.reject(
                            "PURCHASE_PENDING",
                            "Pagamento pendente de confirmação na Google Play (ex.: Pix ou boleto). Assim que aprovado, o Musicpro será ativado."
                        )
                    } else {
                        promise.reject("PURCHASE_EMPTY", "Nenhuma compra confirmada retornada pelo Google Play.")
                    }
                    return
                }

                val client = billingClient
                if (client != null) {
                    acknowledgeIfNeeded(client, purchase) { ackOk ->
                        val map = Arguments.createMap().apply {
                            putBoolean("purchased", true)
                            putString("purchaseToken", purchase.purchaseToken)
                            putString("orderId", purchase.orderId ?: "")
                            putString("productId", purchase.products.firstOrNull() ?: "")
                            putDouble("purchaseTime", purchase.purchaseTime.toDouble())
                            putBoolean("autoRenewing", purchase.isAutoRenewing)
                            putBoolean("acknowledged", ackOk || purchase.isAcknowledged)
                        }
                        promise.resolve(map)
                    }
                } else {
                    val map = Arguments.createMap().apply {
                        putBoolean("purchased", true)
                        putString("purchaseToken", purchase.purchaseToken)
                        putString("orderId", purchase.orderId ?: "")
                        putString("productId", purchase.products.firstOrNull() ?: "")
                        putDouble("purchaseTime", purchase.purchaseTime.toDouble())
                        putBoolean("autoRenewing", purchase.isAutoRenewing)
                        putBoolean("acknowledged", purchase.isAcknowledged)
                    }
                    promise.resolve(map)
                }
            }
            BillingClient.BillingResponseCode.USER_CANCELED -> {
                promise.reject("USER_CANCELED", "Assinatura cancelada pelo usuário.")
            }
            BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED -> {
                promise.reject("ITEM_ALREADY_OWNED", "Você já possui esta assinatura ativa na Google Play.")
            }
            else -> {
                promise.reject(
                    "BILLING_ERROR_\${billingResult.responseCode}",
                    billingResult.debugMessage.ifBlank { "Não foi possível concluir a assinatura na Google Play." }
                )
            }
        }
    }

    @ReactMethod
    fun restoreSubscriptions(productId: String, promise: Promise) {
        ensureConnected(
            onReady = { client ->
                val params = QueryPurchasesParams.newBuilder()
                    .setProductType(BillingClient.ProductType.SUBS)
                    .build()

                client.queryPurchasesAsync(params) { billingResult, purchases ->
                    if (billingResult.responseCode != BillingClient.BillingResponseCode.OK) {
                        promise.reject("RESTORE_ERROR", billingResult.debugMessage)
                        return@queryPurchasesAsync
                    }

                    val activePurchase = purchases.firstOrNull { p ->
                        p.purchaseState == Purchase.PurchaseState.PURCHASED &&
                            (productId.isBlank() || p.products.contains(productId))
                    }

                    if (activePurchase == null) {
                        val map = Arguments.createMap().apply {
                            putBoolean("active", false)
                        }
                        promise.resolve(map)
                        return@queryPurchasesAsync
                    }

                    acknowledgeIfNeeded(client, activePurchase) { ackOk ->
                        val map = Arguments.createMap().apply {
                            putBoolean("active", true)
                            putString("purchaseToken", activePurchase.purchaseToken)
                            putString("orderId", activePurchase.orderId ?: "")
                            putString("productId", activePurchase.products.firstOrNull() ?: productId)
                            putDouble("purchaseTime", activePurchase.purchaseTime.toDouble())
                            putBoolean("autoRenewing", activePurchase.isAutoRenewing)
                            putBoolean("acknowledged", ackOk || activePurchase.isAcknowledged)
                        }
                        promise.resolve(map)
                    }
                }
            },
            onError = { msg -> promise.reject("BILLING_INIT_ERROR", msg) }
        )
    }

    override fun invalidate() {
        mainHandler.post {
            try {
                billingClient?.endConnection()
                billingClient = null
            } catch (_: Exception) {
                // ignore
            }
        }
        super.invalidate()
    }
}
`;

const BILLING_PACKAGE_KT = (pkg) => `package ${pkg}.billing

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class MusicpostrBillingPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> =
        listOf(MusicpostrBillingModule(reactContext))

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> =
        emptyList()
}
`;

function withGooglePlayBilling(config) {
  const androidPackage = config.android?.package || 'com.musicpostr.mobile';

  // 1. Adiciona permissão com.android.vending.BILLING no AndroidManifest.xml
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    manifest['uses-permission'] = manifest['uses-permission'] || [];
    const permName = 'com.android.vending.BILLING';
    const exists = manifest['uses-permission'].some((p) => p.$?.['android:name'] === permName);
    if (!exists) {
      manifest['uses-permission'].push({ $: { 'android:name': permName } });
    }
    return mod;
  });

  // 2. Adiciona dependência Google Play Billing Library v7.1.1 no app/build.gradle
  config = withAppBuildGradle(config, (mod) => {
    let contents = mod.modResults.contents;
    const depLine = '    implementation("com.android.billingclient:billing-ktx:7.1.1")';
    if (!contents.includes('com.android.billingclient:billing')) {
      contents = contents.replace(
        /dependencies\s*\{/,
        `dependencies {\n${depLine}`
      );
    }
    mod.modResults.contents = contents;
    return mod;
  });

  // 3. Gera os arquivos Kotlin do módulo nativo MusicpostrBilling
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
        'billing'
      );
      fs.mkdirSync(targetDir, { recursive: true });
      fs.writeFileSync(
        path.join(targetDir, 'MusicpostrBillingModule.kt'),
        BILLING_MODULE_KT(androidPackage),
        'utf8'
      );
      fs.writeFileSync(
        path.join(targetDir, 'MusicpostrBillingPackage.kt'),
        BILLING_PACKAGE_KT(androidPackage),
        'utf8'
      );
      return mod;
    },
  ]);

  // 4. Registra MusicpostrBillingPackage no MainApplication.kt
  config = withMainApplication(config, (mod) => {
    let contents = mod.modResults.contents;
    const importLine = `import ${androidPackage}.billing.MusicpostrBillingPackage`;
    if (!contents.includes(importLine)) {
      contents = contents.replace(
        /package\s+[\w.]+\s*\n/,
        (match) => `${match}${importLine}\n`
      );
    }
    if (!contents.includes('MusicpostrBillingPackage()')) {
      contents = contents.replace(
        /PackageList\(this\)\.packages\.apply\s*\{/,
        `PackageList(this).packages.apply {\n              add(MusicpostrBillingPackage())`
      );
    }
    mod.modResults.contents = contents;
    return mod;
  });

  return config;
}

module.exports = withGooglePlayBilling;
