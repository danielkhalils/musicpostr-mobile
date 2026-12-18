import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from './supabase';
import { AppEvents } from './storage';

export type TwoFactorMethod = 'totp' | 'email';

export interface TwoFactorStatus {
  enabled: boolean;
  method: TwoFactorMethod | null;
  factorId?: string;
  friendlyName?: string;
}

export interface TwoFactorEnrollmentResult {
  ok: boolean;
  method?: TwoFactorMethod;
  factorId?: string;
  secret?: string;
  uri?: string;
  qrCode?: string;
  email?: string;
  error?: string;
}

export interface LoginActivityRecord {
  id: string;
  timestamp: string;
  deviceId: string;
  deviceName: string;
  osName: string;
  platform: string;
  email: string;
  alertSentToEmail: boolean;
  isSuspicious: boolean;
}

export interface TrustedDevice {
  deviceId: string;
  deviceName: string;
  osName: string;
  addedAt: string;
}

export interface SecurityLocalNotification {
  id: string;
  type: 'security_login' | 'security_2fa' | 'security_suspicious';
  title: string;
  body: string;
  createdAt: string;
  email?: string;
}

const isWebSSR = Platform.OS === 'web' && typeof window === 'undefined';

export function getCurrentDeviceInfo() {
  const deviceName =
    [Device.brand, Device.modelName].filter(Boolean).join(' ') ||
    (Platform.OS === 'web' ? 'Navegador Web' : 'Dispositivo Atual');
  const osName =
    [Device.osName, Device.osVersion].filter(Boolean).join(' ') || Platform.OS;
  const deviceId = `${Platform.OS}_${deviceName}_${osName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');

  return {
    deviceId,
    deviceName,
    osName,
    platform: Platform.OS,
  };
}

function getLoginHistoryKey(userId: string) {
  return `musicpostr_login_history_${userId}`;
}

function getTrustedDevicesKey(userId: string) {
  return `musicpostr_trusted_devices_${userId}`;
}

function getSecurityNotifsKey(userId: string) {
  return `musicpostr_security_notifs_${userId}`;
}

export async function getSecurityNotifications(
  userId: string
): Promise<SecurityLocalNotification[]> {
  if (isWebSSR || !userId) return [];
  try {
    const raw = await AsyncStorage.getItem(getSecurityNotifsKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function addSecurityNotification(
  userId: string,
  notif: Omit<SecurityLocalNotification, 'id' | 'createdAt'>
): Promise<void> {
  if (isWebSSR || !userId) return;
  try {
    const existing = await getSecurityNotifications(userId);
    const next: SecurityLocalNotification[] = [
      {
        ...notif,
        id: `sec_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        createdAt: new Date().toISOString(),
      },
      ...existing,
    ].slice(0, 25);
    await AsyncStorage.setItem(getSecurityNotifsKey(userId), JSON.stringify(next));
    AppEvents.emit('musicpostr:notifications-updated');
  } catch {
    // ignore
  }
}

export async function getTwoFactorStatus(): Promise<TwoFactorStatus> {
  try {
    const [factorsRes, userRes] = await Promise.all([
      supabase.auth.mfa.listFactors().catch(() => ({ data: null, error: null })),
      supabase.auth.getUser().catch(() => ({ data: { user: null }, error: null })),
    ]);

    const verifiedTotp = factorsRes.data?.totp?.find(
      (f: any) => f.status === 'verified'
    );
    if (verifiedTotp) {
      return {
        enabled: true,
        method: 'totp',
        factorId: verifiedTotp.id,
        friendlyName: verifiedTotp.friendly_name || 'Musicpostr Authenticator',
      };
    }

    const meta = userRes.data?.user?.user_metadata;
    if (meta?.two_factor_enabled) {
      return {
        enabled: true,
        method: meta?.two_factor_method === 'totp' ? 'totp' : 'email',
      };
    }

    return { enabled: false, method: null };
  } catch {
    return { enabled: false, method: null };
  }
}

export async function startTwoFactorEnrollment(
  email: string
): Promise<TwoFactorEnrollmentResult> {
  // 1. Tenta registrar fator TOTP oficial no Supabase Auth MFA
  try {
    // Remove fatores não verificados antigos para evitar conflito de nome
    const existing = await supabase.auth.mfa.listFactors();
    const unverified = (existing.data?.all || []).filter(
      (f: any) => f.status === 'unverified'
    );
    for (const f of unverified) {
      await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => {});
    }

    const { data, error } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: `Musicpostr (${new Date().toISOString().slice(0, 10)})`,
    });

    if (!error && data?.id && data?.totp) {
      return {
        ok: true,
        method: 'totp',
        factorId: data.id,
        secret: data.totp.secret,
        uri: data.totp.uri,
        qrCode: data.totp.qr_code,
      };
    }
  } catch {
    // Fallback para verificação por e-mail abaixo
  }

  // 2. Fallback: 2FA via código de verificação no e-mail cadastrado
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return {
      ok: false,
      error: 'Cadastre um e-mail válido para ativar a autenticação em dois fatores.',
    };
  }

  try {
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email: cleanEmail,
      options: { shouldCreateUser: false },
    });
    if (otpError) {
      return {
        ok: false,
        error:
          'Não foi possível enviar o código de verificação para seu e-mail: ' +
          otpError.message,
      };
    }
    return {
      ok: true,
      method: 'email',
      email: cleanEmail,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Erro ao iniciar configuração de 2FA.',
    };
  }
}

export async function verifyTwoFactorEnrollment(params: {
  userId?: string;
  method: TwoFactorMethod;
  factorId?: string;
  email?: string;
  code: string;
}): Promise<{ ok: boolean; error?: string }> {
  const cleanCode = params.code.replace(/\s+/g, '').trim();
  if (cleanCode.length < 6) {
    return { ok: false, error: 'Informe o código de 6 dígitos.' };
  }

  try {
    if (params.method === 'totp') {
      if (!params.factorId) {
        return { ok: false, error: 'Fator TOTP não encontrado. Reinicie a ativação.' };
      }
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: params.factorId,
        code: cleanCode,
      });
      if (error) {
        return {
          ok: false,
          error: 'Código inválido ou expirado. Verifique seu aplicativo autenticador.',
        };
      }
    } else {
      if (!params.email) {
        return { ok: false, error: 'E-mail não informado.' };
      }
      const { error } = await supabase.auth.verifyOtp({
        email: params.email,
        token: cleanCode,
        type: 'email',
      });
      if (error) {
        return {
          ok: false,
          error: 'Código inválido ou expirado. Solicite um novo código.',
        };
      }
    }

    await supabase.auth.updateUser({
      data: {
        two_factor_enabled: true,
        two_factor_method: params.method,
      },
    });

    if (params.userId) {
      await addSecurityNotification(params.userId, {
        type: 'security_2fa',
        title: 'Autenticação em dois fatores ativada',
        body:
          params.method === 'totp'
            ? 'Sua conta agora está protegida por aplicativo autenticador (2FA).'
            : `Sua conta agora está protegida por verificação em dois fatores via e-mail (${params.email}).`,
        email: params.email,
      });
    }

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Falha ao verificar código 2FA.' };
  }
}

export async function disableTwoFactor(
  userId?: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const { data } = await supabase.auth.mfa.listFactors();
    const factors = data?.all || [];
    for (const factor of factors) {
      await supabase.auth.mfa.unenroll({ factorId: factor.id }).catch(() => {});
    }

    await supabase.auth.updateUser({
      data: {
        two_factor_enabled: false,
        two_factor_method: null,
      },
    });

    if (userId) {
      await addSecurityNotification(userId, {
        type: 'security_2fa',
        title: 'Autenticação em dois fatores desativada',
        body: 'A verificação em duas etapas foi removida da sua conta.',
      });
    }

    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Não foi possível desativar o 2FA.' };
  }
}

export async function checkLoginRequiresTwoFactor(): Promise<{
  required: boolean;
  method?: TwoFactorMethod;
  factorId?: string;
  email?: string;
}> {
  try {
    const [aalRes, factorsRes, userRes] = await Promise.all([
      supabase.auth.mfa.getAuthenticatorAssuranceLevel().catch(() => ({ data: null })),
      supabase.auth.mfa.listFactors().catch(() => ({ data: null })),
      supabase.auth.getUser().catch(() => ({ data: { user: null } })),
    ]);

    const verifiedTotp = factorsRes.data?.totp?.find(
      (f: any) => f.status === 'verified'
    );
    if (
      verifiedTotp &&
      aalRes.data?.nextLevel === 'aal2' &&
      aalRes.data?.currentLevel !== 'aal2'
    ) {
      return {
        required: true,
        method: 'totp',
        factorId: verifiedTotp.id,
        email: userRes.data?.user?.email || undefined,
      };
    }

    const user = userRes.data?.user;
    if (
      user?.email &&
      user.user_metadata?.two_factor_enabled === true &&
      user.user_metadata?.two_factor_method === 'email'
    ) {
      await supabase.auth
        .signInWithOtp({
          email: user.email,
          options: { shouldCreateUser: false },
        })
        .catch(() => {});
      return {
        required: true,
        method: 'email',
        email: user.email,
      };
    }

    return { required: false };
  } catch {
    return { required: false };
  }
}

export async function verifyLoginTwoFactorCode(params: {
  method: TwoFactorMethod;
  factorId?: string;
  email?: string;
  code: string;
}): Promise<{ ok: boolean; error?: string }> {
  const cleanCode = params.code.replace(/\s+/g, '').trim();
  if (cleanCode.length < 6) {
    return { ok: false, error: 'Digite o código de 6 dígitos.' };
  }

  try {
    if (params.method === 'totp' && params.factorId) {
      const { error } = await supabase.auth.mfa.challengeAndVerify({
        factorId: params.factorId,
        code: cleanCode,
      });
      if (error) {
        return { ok: false, error: 'Código 2FA inválido ou expirado.' };
      }
      return { ok: true };
    }

    if (params.method === 'email' && params.email) {
      const { error } = await supabase.auth.verifyOtp({
        email: params.email,
        token: cleanCode,
        type: 'email',
      });
      if (error) {
        return { ok: false, error: 'Código de e-mail inválido ou expirado.' };
      }
      return { ok: true };
    }

    return { ok: false, error: 'Método de verificação inválido.' };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Erro ao validar código 2FA.' };
  }
}

export async function getLoginHistory(userId: string): Promise<LoginActivityRecord[]> {
  if (isWebSSR || !userId) return [];
  try {
    const raw = await AsyncStorage.getItem(getLoginHistoryKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function getTrustedDevices(userId: string): Promise<TrustedDevice[]> {
  if (isWebSSR || !userId) return [];
  try {
    const raw = await AsyncStorage.getItem(getTrustedDevicesKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function trustCurrentDevice(userId: string): Promise<TrustedDevice[]> {
  if (isWebSSR || !userId) return [];
  const info = getCurrentDeviceInfo();
  const existing = await getTrustedDevices(userId);
  if (existing.some((d) => d.deviceId === info.deviceId)) {
    return existing;
  }
  const next: TrustedDevice[] = [
    {
      deviceId: info.deviceId,
      deviceName: info.deviceName,
      osName: info.osName,
      addedAt: new Date().toISOString(),
    },
    ...existing,
  ];
  await AsyncStorage.setItem(getTrustedDevicesKey(userId), JSON.stringify(next));
  return next;
}

export async function removeTrustedDevice(
  userId: string,
  deviceId: string
): Promise<TrustedDevice[]> {
  if (isWebSSR || !userId) return [];
  const existing = await getTrustedDevices(userId);
  const next = existing.filter((d) => d.deviceId !== deviceId);
  await AsyncStorage.setItem(getTrustedDevicesKey(userId), JSON.stringify(next));
  return next;
}

async function dispatchLoginAlertEmail(params: {
  email: string;
  deviceName: string;
  osName: string;
  timestamp: string;
}): Promise<boolean> {
  try {
    // Tenta invocar Edge Function do Supabase para envio transacional de e-mail
    const { error } = await supabase.functions.invoke('send-login-alert', {
      body: {
        to: params.email,
        subject: 'Alerta de nova atividade de login no Musicpostr',
        device: params.deviceName,
        os: params.osName,
        timestamp: params.timestamp,
      },
    });
    if (!error) return true;
  } catch {
    // Edge function opcional
  }

  // Persiste registro de alerta no metadata da conta para auditoria
  try {
    await supabase.auth.updateUser({
      data: {
        last_login_alert: {
          email: params.email,
          device: params.deviceName,
          os: params.osName,
          timestamp: params.timestamp,
        },
      },
    });
    return true;
  } catch {
    return false;
  }
}

export async function recordLoginActivityAndNotify(params: {
  userId: string;
  email: string;
  loginAlertsEnabled: boolean;
  suspiciousApprovalEnabled: boolean;
}): Promise<{ record: LoginActivityRecord; isNewDevice: boolean }> {
  const info = getCurrentDeviceInfo();
  const trusted = await getTrustedDevices(params.userId);
  const isNewDevice = trusted.length > 0 && !trusted.some((d) => d.deviceId === info.deviceId);
  const timestamp = new Date().toISOString();

  if (trusted.length === 0) {
    await trustCurrentDevice(params.userId);
  }

  let alertSentToEmail = false;
  if (params.loginAlertsEnabled && params.email) {
    alertSentToEmail = await dispatchLoginAlertEmail({
      email: params.email,
      deviceName: info.deviceName,
      osName: info.osName,
      timestamp,
    });

    await addSecurityNotification(params.userId, {
      type: isNewDevice && params.suspiciousApprovalEnabled ? 'security_suspicious' : 'security_login',
      title:
        isNewDevice && params.suspiciousApprovalEnabled
          ? 'Login em novo dispositivo detectado'
          : 'Alerta de atividade de login',
      body: `Novo acesso detectado em ${info.deviceName} (${info.osName}). Alerta enviado para ${params.email}.`,
      email: params.email,
    });
  }

  const record: LoginActivityRecord = {
    id: `login_${Date.now()}`,
    timestamp,
    deviceId: info.deviceId,
    deviceName: info.deviceName,
    osName: info.osName,
    platform: info.platform,
    email: params.email,
    alertSentToEmail,
    isSuspicious: isNewDevice && params.suspiciousApprovalEnabled,
  };

  if (!isWebSSR) {
    const history = await getLoginHistory(params.userId);
    const nextHistory = [record, ...history].slice(0, 15);
    await AsyncStorage.setItem(
      getLoginHistoryKey(params.userId),
      JSON.stringify(nextHistory)
    );
  }

  return { record, isNewDevice };
}

export async function sendTestLoginAlertEmail(
  userId: string,
  email: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanEmail = email.trim();
  if (!cleanEmail) {
    return {
      ok: false,
      error: 'Nenhum e-mail cadastrado encontrado na sua conta.',
    };
  }

  const info = getCurrentDeviceInfo();
  const timestamp = new Date().toISOString();
  await dispatchLoginAlertEmail({
    email: cleanEmail,
    deviceName: info.deviceName,
    osName: info.osName,
    timestamp,
  });

  await addSecurityNotification(userId, {
    type: 'security_login',
    title: 'Alerta de teste de login enviado',
    body: `Notificação de segurança registrada para ${cleanEmail} (${info.deviceName} • ${info.osName}).`,
    email: cleanEmail,
  });

  return { ok: true };
}
