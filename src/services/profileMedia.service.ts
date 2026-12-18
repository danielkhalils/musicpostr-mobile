import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { supabase } from './supabase';

export type ProfileMediaKind = 'avatar' | 'banner';
export type ImageSourceMode = 'library' | 'camera';

const BUCKET_NAME = 'profile-media';
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/[^A-Za-z0-9+/=]/g, '');
  const len = clean.length;
  let padding = 0;
  if (clean.endsWith('==')) padding = 2;
  else if (clean.endsWith('=')) padding = 1;

  const bytesLen = Math.floor((len * 3) / 4) - padding;
  const bytes = new Uint8Array(bytesLen);

  let byteIndex = 0;
  for (let i = 0; i < len; i += 4) {
    const enc1 = BASE64_CHARS.indexOf(clean[i]);
    const enc2 = BASE64_CHARS.indexOf(clean[i + 1]);
    const enc3 = BASE64_CHARS.indexOf(clean[i + 2]);
    const enc4 = BASE64_CHARS.indexOf(clean[i + 3]);

    const chr1 = (enc1 << 2) | (enc2 >> 4);
    const chr2 = ((enc2 & 15) << 4) | (enc3 >> 2);
    const chr3 = ((enc3 & 3) << 6) | enc4;

    if (byteIndex < bytesLen) bytes[byteIndex++] = chr1;
    if (enc3 !== -1 && byteIndex < bytesLen) bytes[byteIndex++] = chr2;
    if (enc4 !== -1 && byteIndex < bytesLen) bytes[byteIndex++] = chr3;
  }

  return bytes;
}

function getFileExtension(mimeType?: string | null, uri?: string): string {
  if (mimeType) {
    if (mimeType.includes('png')) return 'png';
    if (mimeType.includes('webp')) return 'webp';
    if (mimeType.includes('jpeg') || mimeType.includes('jpg')) return 'jpg';
  }
  const uriMatch = uri?.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);
  if (uriMatch?.[1]) {
    const ext = uriMatch[1].toLowerCase();
    if (['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      return ext === 'jpeg' ? 'jpg' : ext;
    }
  }
  return 'jpg';
}

export interface PickAndUploadResult {
  canceled?: boolean;
  url?: string;
  error?: string;
}

/**
 * Abre a galeria ou a câmera, aplica recorte (1:1 avatar, 16:9 banner)
 * e faz upload obrigatório para o Supabase Storage (sem fallback Base64).
 */
export async function pickAndUploadProfileMedia(
  userId: string,
  kind: ProfileMediaKind,
  source: ImageSourceMode = 'library'
): Promise<PickAndUploadResult> {
  try {
    if (source === 'camera') {
      if (Platform.OS === 'web') {
        return { error: 'A câmera direta não está disponível no navegador. Use a galeria.' };
      }
      const camPerm = await ImagePicker.requestCameraPermissionsAsync();
      if (!camPerm.granted) {
        return { error: 'Permissão de câmera negada. Habilite nas configurações do dispositivo.' };
      }
    } else if (Platform.OS !== 'web') {
      const libPerm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!libPerm.granted) {
        return { error: 'Permissão para acessar a galeria negada. Habilite nas configurações do dispositivo.' };
      }
    }

    const pickerOptions: ImagePicker.ImagePickerOptions = {
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: kind === 'avatar' ? [1, 1] : [16, 9],
      quality: 0.65,
      base64: true,
    };

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(pickerOptions)
        : await ImagePicker.launchImageLibraryAsync(pickerOptions);

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { canceled: true };
    }

    const { data: sessionData } = await supabase.auth.getSession();
    const authUserId = sessionData?.session?.user?.id || userId;
    if (!sessionData?.session?.access_token || !authUserId) {
      return {
        error: 'Sua sessão expirou. Faça login novamente para alterar a foto.',
      };
    }

    const asset = result.assets[0];
    const mimeType = asset.mimeType || 'image/jpeg';
    const ext = getFileExtension(mimeType, asset.uri);

    // Caminho fixo por usuário/tipo evita acumular arquivos órfãos no Storage
    // e garante correspondência exata com auth.uid() nas políticas RLS
    const filePath = `${authUserId}/${kind}.${ext}`;

    let bytes: Uint8Array | null = null;
    if (asset.base64) {
      bytes = base64ToUint8Array(asset.base64);
    } else if (asset.uri) {
      const res = await fetch(asset.uri);
      const arrBuf = await res.arrayBuffer();
      bytes = new Uint8Array(arrBuf);
    }

    if (!bytes || bytes.length === 0) {
      return { error: 'Não foi possível ler o arquivo de imagem selecionado.' };
    }

    if (bytes.length > MAX_UPLOAD_BYTES) {
      return { error: 'A imagem excede o limite máximo de 5 MB. Escolha uma foto menor.' };
    }

    const { error: uploadError } = await supabase.storage
      .from(BUCKET_NAME)
      .upload(filePath, bytes, {
        contentType: mimeType,
        cacheControl: '31536000', // 1 ano de cache no CDN/dispositivo (economiza Storage Egress)
        upsert: true,
      });

    if (uploadError) {
      console.error('[ProfileMedia] Erro no upload para o Supabase Storage:', uploadError.message);
      return {
        error: `Falha ao enviar imagem (${uploadError.message}). Verifique se o bucket "${BUCKET_NAME}" e as políticas RLS estão ativos.`,
      };
    }

    const { data: publicData } = supabase.storage.from(BUCKET_NAME).getPublicUrl(filePath);
    if (!publicData?.publicUrl) {
      return { error: 'Imagem enviada, mas não foi possível gerar a URL pública.' };
    }

    // Query param força o app/CDN a atualizar a foto imediatamente após a troca
    return { url: `${publicData.publicUrl}?t=${Date.now()}` };
  } catch (err: any) {
    console.error('[ProfileMedia] Erro inesperado ao selecionar/enviar imagem:', err);
    return { error: err?.message || 'Erro ao processar a imagem.' };
  }
}