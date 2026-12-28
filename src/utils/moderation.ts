import type { AudienceOption } from "@/services/settings.service";

const EXPLICIT_PATTERNS = [
  /\b(porra|caralho|puta|merda|foda|foder|buceta|cuzao|cuzão|arrombado|desgraça|viado|bosta|cacete)\b/i,
  /\b(fuck|fucking|shit|bitch|asshole|dick|pussy|cunt|motherfucker|bastard|nsfw)\b/i,
  /\b(mierda|joder|puto|cabron|cabrón|coño|gilipollas|pendejo)\b/i,
];

export function containsExplicitContent(text?: string | null): boolean {
  if (!text) return false;
  return EXPLICIT_PATTERNS.some((re) => re.test(text));
}

/**
 * Retorna true se o álbum foi lançado nos últimos 7 dias e o texto da review é longo (>= 80 caracteres).
 */
export function isRecentReleaseSpoiler(
  releaseDate?: string | null,
  comment?: string | null,
): boolean {
  if (!comment || comment.trim().length < 80) return false;
  if (!releaseDate) return false;

  const parsed = Date.parse(releaseDate);
  if (!Number.isFinite(parsed)) return false;

  const diffDays = (Date.now() - parsed) / (1000 * 60 * 60 * 24);
  return diffDays >= -1 && diffDays <= 7;
}

export interface ProfilePrivacyPrefs {
  whoCanComment: AudienceOption;
  whoCanMention: AudienceOption;
  whoCanMessage: AudienceOption;
  showOnlineStatus: boolean;
  showListeningActivity: boolean;
  discoverableByContact: boolean;
  allowSearchEngineIndexing: boolean;
}

export const DEFAULT_PROFILE_PRIVACY: ProfilePrivacyPrefs = {
  whoCanComment: "everyone",
  whoCanMention: "everyone",
  whoCanMessage: "friends",
  showOnlineStatus: true,
  showListeningActivity: true,
  discoverableByContact: false,
  allowSearchEngineIndexing: true,
};

/**
 * Extrai preferências de privacidade salvas dentro do JSONB `profiles.socials._privacy`.
 */
export function extractProfilePrivacy(
  socials?: Record<string, any> | null,
): ProfilePrivacyPrefs {
  if (!socials || typeof socials !== "object") {
    return { ...DEFAULT_PROFILE_PRIVACY };
  }
  const raw = socials._privacy;
  if (!raw) return { ...DEFAULT_PROFILE_PRIVACY };
  try {
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!parsed || typeof parsed !== "object") {
      return { ...DEFAULT_PROFILE_PRIVACY };
    }
    return {
      ...DEFAULT_PROFILE_PRIVACY,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_PROFILE_PRIVACY };
  }
}

export function extractProfileExtras(socials?: Record<string, any> | null): {
  pronouns: string;
  location: string;
} {
  if (!socials || typeof socials !== "object") {
    return { pronouns: "", location: "" };
  }
  return {
    pronouns: typeof socials._pronouns === "string" ? socials._pronouns : "",
    location: typeof socials._location === "string" ? socials._location : "",
  };
}
