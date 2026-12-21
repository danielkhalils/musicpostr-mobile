import { Linking, NativeModules, Platform } from 'react-native';
import { supabase } from './supabase';
import { updateUserProStatus } from './profile.service';

/**
 * ID do produto de assinatura mensal criado no Google Play Console
 * (Monetizar com o Google Play -> Produtos -> Assinaturas).
 * Pode ser sobrescrito via variável de ambiente EXPO_PUBLIC_PLAY_BILLING_SUB_ID.
 */
export const MUSICPRO_SUBSCRIPTION_ID =
  (process.env.EXPO_PUBLIC_PLAY_BILLING_SUB_ID || '').trim() || 'musicpro_monthly';

export const MUSICPRO_FALLBACK_PRICE = 'R$ 7,99';
export const ANDROID_PACKAGE_NAME = 'com.musicpostr.mobile';

export interface SubscriptionOfferInfo {
  productId: string;
  formattedPrice: string;
  title?: string;
  description?: string;
  isLiveFromStore: boolean;
}

export interface PurchaseSubscriptionResult {
  success: boolean;
  canceled?: boolean;
  pending?: boolean;
  alreadyOwned?: boolean;
  purchaseToken?: string;
  orderId?: string;
  autoRenewing?: boolean;
  error?: string;
}

export interface RestoreSubscriptionResult {
  active: boolean;
  supported: boolean;
  purchaseToken?: string;
  orderId?: string;
  autoRenewing?: boolean;
  error?: string;
}

function getNativeBillingModule(): any | null {
  if (Platform.OS !== 'android') return null;
  const mod = (NativeModules as any)?.MusicpostrBilling;
  if (mod && typeof mod.purchaseSubscription === 'function') {
    return mod;
  }
  return null;
}

export function isGooglePlayBillingSupported(): boolean {
  return Boolean(getNativeBillingModule());
}

/**
 * Busca os detalhes e o preço oficial da assinatura mensal direto da Google Play Store.
 * Retorna o preço padrão (R$ 7,99) como fallback quando offline ou fora de build nativo.
 */
export async function fetchMusicproSubscriptionOffer(): Promise<SubscriptionOfferInfo> {
  const nativeMod = getNativeBillingModule();
  if (!nativeMod) {
    return {
      productId: MUSICPRO_SUBSCRIPTION_ID,
      formattedPrice: MUSICPRO_FALLBACK_PRICE,
      isLiveFromStore: false,
    };
  }

  try {
    const details = await nativeMod.getSubscriptionDetails(MUSICPRO_SUBSCRIPTION_ID);
    const formattedPrice =
      details?.formattedPrice && String(details.formattedPrice).trim()
        ? String(details.formattedPrice).trim()
        : MUSICPRO_FALLBACK_PRICE;

    return {
      productId: String(details?.productId || MUSICPRO_SUBSCRIPTION_ID),
      formattedPrice,
      title: details?.title ? String(details.title) : undefined,
      description: details?.description ? String(details.description) : undefined,
      isLiveFromStore: true,
    };
  } catch {
    return {
      productId: MUSICPRO_SUBSCRIPTION_ID,
      formattedPrice: MUSICPRO_FALLBACK_PRICE,
      isLiveFromStore: false,
    };
  }
}

/**
 * Persiste a assinatura ativa (ou inativa) no Supabase (`profiles` + `user_subscriptions`).
 */
async function syncSubscriptionToSupabase(params: {
  userId: string;
  active: boolean;
  productId?: string;
  purchaseToken?: string;
  orderId?: string;
  autoRenewing?: boolean;
}): Promise<void> {
  const nowIso = new Date().toISOString();

  // 1. Atualiza o status principal de Pro no perfil (compatível com o fluxo existente)
  await updateUserProStatus(params.userId, params.active);

  // 2. Salva metadados da assinatura da Play Store (se a migration 12 já estiver aplicada)
  try {
    await supabase
      .from('profiles')
      .update({
        pro_product_id: params.active ? params.productId || MUSICPRO_SUBSCRIPTION_ID : null,
        pro_purchase_token: params.active ? params.purchaseToken || null : null,
        pro_order_id: params.active ? params.orderId || null : null,
        pro_auto_renewing: params.active ? Boolean(params.autoRenewing ?? true) : false,
      })
      .eq('id', params.userId);
  } catch {
    // ignora se colunas extras ainda não foram criadas
  }

  if (params.purchaseToken) {
    try {
      await supabase.from('user_subscriptions').upsert(
        {
          user_id: params.userId,
          store: 'google_play',
          product_id: params.productId || MUSICPRO_SUBSCRIPTION_ID,
          purchase_token: params.purchaseToken,
          order_id: params.orderId || null,
          status: params.active ? 'active' : 'expired',
          auto_renewing: Boolean(params.autoRenewing ?? params.active),
          purchased_at: nowIso,
          updated_at: nowIso,
        },
        { onConflict: 'user_id,product_id' }
      );
    } catch {
      // ignora se tabela ainda não foi criada
    }
  }
}

/**
 * Inicia a cobrança oficial da assinatura mensal do Musicpro pelo Google Play Store.
 */
export async function subscribeMusicproMonthly(
  userId: string
): Promise<PurchaseSubscriptionResult> {
  if (!userId) {
    return { success: false, error: 'Faça login para assinar o Musicpro.' };
  }

  if (Platform.OS !== 'android') {
    return {
      success: false,
      error: 'A cobrança via Google Play Store está disponível exclusivamente no aplicativo Android.',
    };
  }

  const nativeMod = getNativeBillingModule();
  if (!nativeMod) {
    return {
      success: false,
      error:
        'A cobrança pelo Google Play requer um build nativo Android instalado pela Google Play Store (teste interno, teste fechado ou produção).',
    };
  }

  try {
    const res = await nativeMod.purchaseSubscription(MUSICPRO_SUBSCRIPTION_ID);
    if (res?.purchased) {
      await syncSubscriptionToSupabase({
        userId,
        active: true,
        productId: String(res.productId || MUSICPRO_SUBSCRIPTION_ID),
        purchaseToken: res.purchaseToken ? String(res.purchaseToken) : undefined,
        orderId: res.orderId ? String(res.orderId) : undefined,
        autoRenewing: Boolean(res.autoRenewing ?? true),
      });

      return {
        success: true,
        purchaseToken: res.purchaseToken ? String(res.purchaseToken) : undefined,
        orderId: res.orderId ? String(res.orderId) : undefined,
        autoRenewing: Boolean(res.autoRenewing ?? true),
      };
    }

    return {
      success: false,
      error: 'Não foi possível confirmar a assinatura no Google Play.',
    };
  } catch (err: any) {
    const code = String(err?.code || '');
    const message = String(err?.message || '');

    if (code === 'USER_CANCELED') {
      return { success: false, canceled: true };
    }
    if (code === 'PURCHASE_PENDING') {
      return {
        success: false,
        pending: true,
        error:
          message ||
          'Pagamento pendente na Google Play. Assim que for aprovado, seu Musicpro será liberado automaticamente.',
      };
    }
    if (code === 'ITEM_ALREADY_OWNED') {
      // Restaura automaticamente caso o usuário já possua a assinatura ativa na conta Google
      const restored = await restoreMusicproSubscription(userId);
      if (restored.active) {
        return {
          success: true,
          alreadyOwned: true,
          purchaseToken: restored.purchaseToken,
          orderId: restored.orderId,
          autoRenewing: restored.autoRenewing,
        };
      }
      return {
        success: false,
        alreadyOwned: true,
        error: 'Você já possui uma assinatura ativa nesta conta Google Play.',
      };
    }

    return {
      success: false,
      error: message || 'Erro ao iniciar pagamento na Google Play Store.',
    };
  }
}

/**
 * Verifica/restaura assinaturas ativas da conta Google Play do dispositivo e sincroniza no Supabase.
 */
export async function restoreMusicproSubscription(
  userId: string
): Promise<RestoreSubscriptionResult> {
  const nativeMod = getNativeBillingModule();
  if (!nativeMod || !userId) {
    return { active: false, supported: false };
  }

  try {
    const res = await nativeMod.restoreSubscriptions(MUSICPRO_SUBSCRIPTION_ID);
    const active = Boolean(res?.active);
    await syncSubscriptionToSupabase({
      userId,
      active,
      productId: res?.productId ? String(res.productId) : MUSICPRO_SUBSCRIPTION_ID,
      purchaseToken: res?.purchaseToken ? String(res.purchaseToken) : undefined,
      orderId: res?.orderId ? String(res.orderId) : undefined,
      autoRenewing: Boolean(res?.autoRenewing ?? active),
    });

    return {
      active,
      supported: true,
      purchaseToken: res?.purchaseToken ? String(res.purchaseToken) : undefined,
      orderId: res?.orderId ? String(res.orderId) : undefined,
      autoRenewing: Boolean(res?.autoRenewing ?? active),
    };
  } catch (err: any) {
    return {
      active: false,
      supported: true,
      error: err?.message || 'Não foi possível verificar sua assinatura na Google Play.',
    };
  }
}

/**
 * Abre a página oficial de gerenciamento/cancelamento de assinaturas na Google Play Store.
 */
export async function openPlayStoreSubscriptionManagement(): Promise<void> {
  const url = `https://play.google.com/store/account/subscriptions?sku=${encodeURIComponent(
    MUSICPRO_SUBSCRIPTION_ID
  )}&package=${encodeURIComponent(ANDROID_PACKAGE_NAME)}`;
  try {
    await Linking.openURL(url);
  } catch {
    await Linking.openURL('https://play.google.com/store/account/subscriptions').catch(() => {});
  }
}
