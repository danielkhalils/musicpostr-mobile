import { PageHeader } from "@/components/PageHeader";
import { SmoothModal } from "@/components/SmoothModal";
import { SocialIcon } from "@/components/SocialIcon";
import {
  SettingsChoiceGroup,
  SettingsDivider,
  SettingsInputField,
  SettingsMenuRow,
  SettingsPrefixedInputField,
  SettingsSectionCard,
  SettingsSubHeader,
  SettingsToggleRow,
} from '@/components/settings/SettingsPrimitives';
import { useAuth } from '@/context/AuthContext';
import { showDynamicToast } from '@/context/ToastContext';
import { showConfirmDialog } from '@/context/ConfirmModalContext';
import { useSettings } from '@/context/SettingsContext';
import { useAppTheme } from '@/context/ThemeContext';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { signInWithOAuthProvider } from '@/services/auth.service';
import {
    notifyCatalogUpdated,
    subscribeAlbumsUpdated,
} from "@/services/musicBrainz.service";
import {
    blockUser,
    getBlockedUsersFromSupabase,
    getProfileByUsername,
    getUserFavoriteAlbums,
    getUserFriends,
    getUserListsFromSupabase,
    getUserReviews,
    unblockUser,
} from "@/services/profile.service";
import {
    pickAndUploadProfileMedia,
    type ImageSourceMode,
    type ProfileMediaKind,
} from "@/services/profileMedia.service";
import {
    disableTwoFactor,
    getLoginHistory,
    getTwoFactorStatus,
    sendTestLoginAlertEmail,
    startTwoFactorEnrollment,
    verifyTwoFactorEnrollment,
    type LoginActivityRecord,
    type TwoFactorMethod,
} from "@/services/security.service";
import {
    clearTemporaryCache,
    clearUserLocalData,
    DEFAULT_EXTENDED_SETTINGS,
    getTemporaryCacheCount,
    loadExtendedSettings,
    normalizeHandleTag,
    saveExtendedSettings,
    type ExtendedSettings,
} from "@/services/settings.service";
import { AppEvents } from "@/services/storage";
import { supabase } from "@/services/supabase";
import {
    extractProfileExtras,
    extractProfilePrivacy,
} from "@/utils/moderation";
import { safeGoBack } from "@/utils/navigation";
import {
    buildSocialUrl,
    extractSocialHandle,
    openSocialLink,
    SOCIAL_PLATFORM_CONFIG,
    type SocialPlatformKey,
} from "@/utils/social";
import Constants from "expo-constants";
import * as Device from "expo-device";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import {
    AlertTriangle,
    ArrowLeftRight,
    BellRing,
    Camera,
    CheckCircle2,
    ChevronRight,
    Clock,
    Copy,
    Crown,
    Download,
    EyeOff,
    FileText,
    Globe,
    HardDrive,
    HelpCircle,
    Image as ImageIcon,
    Info,
    KeyRound,
    LockKeyhole,
    LogOut,
    Mail,
    MessageSquareOff,
    Moon,
    Plus,
    Save,
    Search,
    ShieldCheck,
    Smartphone,
    Sparkles,
    Sun,
    Trash2,
    User,
    UserCircle2,
    UserPlus,
    UserX,
    X,
} from "lucide-react-native";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Alert,
    Animated,
    BackHandler,
    Easing,
    KeyboardAvoidingView,
    Linking,
    Platform,
    ScrollView,
    Share,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type SettingsSection =
  | "hub"
  | "profile"
  | "account"
  | "security"
  | "privacy"
  | "moderation"
  | "notifications"
  | "appearance"
  | "data_about";

interface HubItemDef {
  id: Exclude<SettingsSection, "hub">;
  group: "account" | "privacy" | "experience";
  title: string;
  subtitle: string;
  keywords: string;
}

const SOCIAL_KEYS: SocialPlatformKey[] = [
  "instagram",
  "tiktok",
  "twitter",
  "threads",
  "lastfm",
  "spotify",
  "apple_music",
  "youtube",
  "discord",
  "website",
];

export default function SettingsScreen() {
  const { colors, isDark, setDarkMode } = useAppTheme();
  const { user, profile: authProfile, updateProfileData, signOut } = useAuth();
  const { t, tr, dailyUsageMinutes, triggerHaptic } = useSettings();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const params = useLocalSearchParams<{ section?: string }>();

  const validSections: SettingsSection[] = [
    "hub",
    "profile",
    "account",
    "security",
    "privacy",
    "moderation",
    "notifications",
    "appearance",
    "data_about",
  ];
  const initialSectionParam =
    typeof params.section === "string" &&
    validSections.includes(params.section as SettingsSection)
      ? (params.section as SettingsSection)
      : "hub";
  const openedDirectlySection =
    initialSectionParam !== "hub" ? initialSectionParam : null;

  const [activeSection, setActiveSection] =
    useState<SettingsSection>(initialSectionParam);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    if (
      typeof params.section === "string" &&
      validSections.includes(params.section as SettingsSection)
    ) {
      setActiveSection(params.section as SettingsSection);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.section]);

  // Campos sincronizados com Supabase (profiles)
  const [name, setName] = useState(authProfile?.full_name || "");
  const [username, setUsername] = useState(authProfile?.username || "");
  const [bio, setBio] = useState(authProfile?.bio || "");
  const [avatarUrl, setAvatarUrl] = useState(authProfile?.avatar_url || "");
  const [bannerUrl, setBannerUrl] = useState(authProfile?.banner_url || "");

  // Handles de redes sociais e streaming (usuário digita apenas o username)
  const [socialHandles, setSocialHandles] = useState<
    Record<SocialPlatformKey, string>
  >(() => {
    const raw = (authProfile?.socials || {}) as Record<string, string>;
    return SOCIAL_KEYS.reduce(
      (acc, key) => {
        acc[key] = extractSocialHandle(key, raw[key] || "");
        return acc;
      },
      {} as Record<SocialPlatformKey, string>,
    );
  });

  const [email, setEmail] = useState(authProfile?.email || user?.email || "");
  const [phone, setPhone] = useState(authProfile?.phone || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isLinkedGoogle, setIsLinkedGoogle] = useState(
    authProfile?.is_linked_google ?? false,
  );
  const [isLinkedApple, setIsLinkedApple] = useState(
    authProfile?.is_linked_apple ?? false,
  );

  const [profileVisibility, setProfileVisibility] = useState<
    "public" | "private"
  >(authProfile?.profile_visibility || "public");
  const [emailNotif, setEmailNotif] = useState(
    authProfile?.email_notif ?? true,
  );
  const [communityNotif, setCommunityNotif] = useState(
    authProfile?.community_notif ?? true,
  );
  const [releasesNotif, setReleasesNotif] = useState(
    authProfile?.releases_notif ?? false,
  );

  // Configurações estendidas persistidas em AsyncStorage
  const [ext, setExt] = useState<ExtendedSettings>(DEFAULT_EXTENDED_SETTINGS);
  const [newBlockedInput, setNewBlockedInput] = useState("");
  const [newMutedUserInput, setNewMutedUserInput] = useState("");
  const [newMutedWordInput, setNewMutedWordInput] = useState("");

  // Estados de Segurança (2FA & Histórico de Login)
  const [twoFactorMethod, setTwoFactorMethod] =
    useState<TwoFactorMethod | null>(null);
  const [isTwoFactorModalOpen, setIsTwoFactorModalOpen] = useState(false);
  const [twoFactorLoading, setTwoFactorLoading] = useState(false);
  const [twoFactorSetupData, setTwoFactorSetupData] = useState<{
    method: TwoFactorMethod;
    factorId?: string;
    secret?: string;
    email?: string;
  } | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);
  const [loginHistory, setLoginHistory] = useState<LoginActivityRecord[]>([]);
  const [sendingTestAlert, setSendingTestAlert] = useState(false);

  // Estados de Dados & Modal Legal
  const [cacheCount, setCacheCount] = useState<number>(0);
  const [isExportingData, setIsExportingData] = useState(false);
  const [infoModal, setInfoModal] = useState<{
    title: string;
    body: string;
    actionLabel?: string;
    onAction?: () => void;
  } | null>(null);

  // Estados de feedback
  const [isSaving, setIsSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState<ProfileMediaKind | null>(
    null,
  );
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const hubItems = useMemo<HubItemDef[]>(
    () => [
      {
        id: "profile",
        group: "account",
        title: t("settings.hub.profile.title"),
        subtitle: t("settings.hub.profile.sub"),
        keywords:
          "perfil nome username bio pronomes localizacao avatar banner instagram tiktok twitter lastfm youtube threads discord spotify site profile",
      },
      {
        id: "account",
        group: "account",
        title: t("settings.hub.account.title"),
        subtitle: t("settings.hub.account.sub"),
        keywords:
          "conta email telefone google spotify lastfm vinculada login provedor account",
      },
      {
        id: "security",
        group: "account",
        title: t("settings.hub.security.title"),
        subtitle: t("settings.hub.security.sub"),
        keywords:
          "seguranca senha password 2fa dois fatores autenticacao dispositivos sessoes ativas alertas email security",
      },
      {
        id: "privacy",
        group: "privacy",
        title: t("settings.hub.privacy.title"),
        subtitle: t("settings.hub.privacy.sub"),
        keywords:
          "privacidade publico privado comentarios mencoes mensagens online atividade musical busca indexacao privacy",
      },
      {
        id: "moderation",
        group: "privacy",
        title: t("settings.hub.moderation.title"),
        subtitle: t("settings.hub.moderation.sub"),
        keywords:
          "moderacao bloqueados silenciados palavras ocultas filtro explicito nsfw spoilers bem estar limite tempo moderation",
      },
      {
        id: "notifications",
        group: "privacy",
        title: t("settings.hub.notifications.title"),
        subtitle: t("settings.hub.notifications.sub"),
        keywords:
          "notificacoes push email curtidas comentarios seguidores mencoes lancamentos listas resumo notifications",
      },
      {
        id: "appearance",
        group: "experience",
        title: t("settings.hub.appearance.title"),
        subtitle: t("settings.hub.appearance.sub"),
        keywords:
          "aparencia tema escuro claro dark light modelo interface avaliacoes estrelas nota escala qualidade capas idioma portugues ingles espanhol language acessibilidade contraste animacoes vibracao tatil appearance",
      },
      {
        id: "data_about",
        group: "experience",
        title: t("settings.hub.data.title"),
        subtitle: t("settings.hub.data.sub"),
        keywords:
          "dados armazenamento cache limpar lgpd exportar suporte ajuda termos privacidade diretrizes versao sobre desativar excluir conta data storage",
      },
    ],
    [t],
  );

  useEffect(() => {
    if (!authProfile && !user) return;
    const socials = (authProfile?.socials || {}) as Record<string, any>;
    setName(authProfile?.full_name || "");
    setUsername(authProfile?.username || "");
    setBio(authProfile?.bio || "");
    setAvatarUrl(authProfile?.avatar_url || "");
    setBannerUrl(authProfile?.banner_url || "");

    const nextHandles = SOCIAL_KEYS.reduce(
      (acc, key) => {
        acc[key] = extractSocialHandle(
          key,
          typeof socials[key] === "string" ? socials[key] : "",
        );
        return acc;
      },
      {} as Record<SocialPlatformKey, string>,
    );
    setSocialHandles(nextHandles);

    setEmail(authProfile?.email || user?.email || "");
    setPhone(authProfile?.phone || "");
    setIsLinkedGoogle(authProfile?.is_linked_google ?? false);
    setIsLinkedApple(authProfile?.is_linked_apple ?? false);
    setProfileVisibility(authProfile?.profile_visibility || "public");
    setEmailNotif(authProfile?.email_notif ?? true);
    setCommunityNotif(authProfile?.community_notif ?? true);
    setReleasesNotif(authProfile?.releases_notif ?? false);
  }, [authProfile, user]);

  useEffect(() => {
    let active = true;
    const syncSettingsAndModeration = async () => {
      const [loaded, dbBlocked, twoFa, history, cachedItems] =
        await Promise.all([
          loadExtendedSettings(user?.id),
          user?.id ? getBlockedUsersFromSupabase(user.id) : Promise.resolve([]),
          user?.id
            ? getTwoFactorStatus()
            : Promise.resolve({ enabled: false, method: null }),
          user?.id ? getLoginHistory(user.id) : Promise.resolve([]),
          getTemporaryCacheCount(),
        ]);
      if (!active) return;

      const mergedBlockedMap = new Map<string, string>();
      for (const b of dbBlocked) {
        const tag = normalizeHandleTag(b.username);
        if (tag) mergedBlockedMap.set(tag, tag);
      }
      for (const localTag of loaded.blockedUsers || []) {
        const tag = normalizeHandleTag(localTag);
        if (tag) mergedBlockedMap.set(tag, tag);
      }

      const extras = extractProfileExtras(authProfile?.socials);
      const serverPrivacy = extractProfilePrivacy(authProfile?.socials);

      setTwoFactorMethod(twoFa.method);
      setLoginHistory(history);
      setCacheCount(cachedItems);

      setExt({
        ...loaded,
        pronouns: loaded.pronouns || extras.pronouns,
        location: loaded.location || extras.location,
        twoFactorEnabled: twoFa.enabled || loaded.twoFactorEnabled,
        whoCanComment: loaded.whoCanComment || serverPrivacy.whoCanComment,
        whoCanMention: loaded.whoCanMention || serverPrivacy.whoCanMention,
        whoCanMessage: loaded.whoCanMessage || serverPrivacy.whoCanMessage,
        blockedUsers: Array.from(mergedBlockedMap.values()),
      });
    };

    void syncSettingsAndModeration();
    const unsubSettings = AppEvents.on("musicpostr:settings-updated", () => {
      void syncSettingsAndModeration();
    });
    const unsubCatalog = subscribeAlbumsUpdated(() => {
      void syncSettingsAndModeration();
    });

    return () => {
      active = false;
      unsubSettings();
      unsubCatalog();
    };
  }, [user?.id, authProfile?.socials]);

  const [sectionOpacity] = useState(() => new Animated.Value(1));
  const [sectionTranslateX] = useState(() => new Animated.Value(0));
  const [transitionDirection, setTransitionDirection] = useState<1 | -1>(1);
  const isFirstSectionRender = useRef(true);

  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false });

    if (isFirstSectionRender.current) {
      isFirstSectionRender.current = false;
      return;
    }

    if (ext.reduceMotion) {
      sectionOpacity.setValue(1);
      sectionTranslateX.setValue(0);
      return;
    }

    sectionOpacity.setValue(0);
    sectionTranslateX.setValue(transitionDirection * 24);

    Animated.parallel([
      Animated.timing(sectionOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(sectionTranslateX, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start();
  }, [
    activeSection,
    transitionDirection,
    sectionOpacity,
    sectionTranslateX,
    ext.reduceMotion,
  ]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (activeSection !== "hub") {
        setTransitionDirection(-1);
        setErrorMessage(null);
        setActiveSection("hub");
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeSection]);

  const openSection = (section: SettingsSection) => {
    triggerHaptic(8);
    setTransitionDirection(section === "hub" ? -1 : 1);
    setErrorMessage(null);
    setActiveSection(section);
  };

  const updateExt = <K extends keyof ExtendedSettings>(
    key: K,
    value: ExtendedSettings[K],
  ) => {
    triggerHaptic(8);
    setExt((prev) => {
      const next = { ...prev, [key]: value };
      saveExtendedSettings(next, user?.id).catch(() => {});
      return next;
    });
  };

  const showToast = (msg: string) => {
    triggerHaptic(12);
    showDynamicToast({
      title: tr(msg),
      type: "success",
    });
  };

  /**
   * Confirma o salvamento com toast estilo Dynamic Island e retorna para a tela anterior.
   */
  const confirmSaveAndGoBack = (message?: string) => {
    const finalMsg = message ? tr(message) : t("common.savedMessage");
    triggerHaptic(15);
    showToast(finalMsg);

    if (openedDirectlySection && activeSection === openedDirectlySection) {
      safeGoBack("/(tabs)/profile");
    } else if (activeSection !== "hub") {
      setTransitionDirection(-1);
      setErrorMessage(null);
      setActiveSection("hub");
    } else {
      safeGoBack("/(tabs)/profile");
    }
  };

  const handleUploadProfilePhoto = async (
    kind: ProfileMediaKind,
    source: ImageSourceMode,
  ) => {
    if (!user) {
      setErrorMessage("Faça login para enviar fotos de avatar e capa.");
      return;
    }
    setErrorMessage(null);
    setUploadingMedia(kind);
    try {
      const result = await pickAndUploadProfileMedia(user.id, kind, source);
      if (result.canceled) return;
      if (result.error || !result.url) {
        setErrorMessage(result.error || "Não foi possível enviar a imagem.");
        return;
      }

      if (kind === "avatar") {
        setAvatarUrl(result.url);
      } else {
        setBannerUrl(result.url);
      }

      const saved = await updateProfileData(
        kind === "avatar"
          ? { avatar_url: result.url }
          : { banner_url: result.url },
      );
      if (saved.success) {
        showToast(
          kind === "avatar"
            ? "Foto de avatar atualizada com sucesso!"
            : "Foto de capa atualizada com sucesso!",
        );
      } else {
        setErrorMessage("Imagem enviada, mas houve erro ao salvar no perfil.");
      }
    } finally {
      setUploadingMedia(null);
    }
  };

  const buildMergedSocialsPayload = () => {
    const builtSocials: Record<string, any> = {};
    for (const key of SOCIAL_KEYS) {
      const url = buildSocialUrl(key, socialHandles[key] || "");
      if (url) {
        builtSocials[key] = url;
      }
    }

    // Persiste pronomes, localização e preferências de privacidade junto ao JSONB do perfil
    if (ext.pronouns.trim()) builtSocials._pronouns = ext.pronouns.trim();
    if (ext.location.trim()) builtSocials._location = ext.location.trim();
    builtSocials._privacy = {
      whoCanComment: ext.whoCanComment,
      whoCanMention: ext.whoCanMention,
      whoCanMessage: ext.whoCanMessage,
      showOnlineStatus: ext.showOnlineStatus,
      showListeningActivity: ext.showListeningActivity,
      discoverableByContact: ext.discoverableByContact,
      allowSearchEngineIndexing: ext.allowSearchEngineIndexing,
    };

    return builtSocials;
  };

  const handleSaveProfileAndAccount = async (customSuccessMessage?: string) => {
    setIsSaving(true);
    setErrorMessage(null);

    const cleanUsername = username
      .trim()
      .replace(/^@+/, "")
      .replace(/\s+/g, "");
    if (
      activeSection === "profile" &&
      (!cleanUsername || cleanUsername.length < 3)
    ) {
      setErrorMessage(
        "O username deve ter pelo menos 3 caracteres sem espaços.",
      );
      setIsSaving(false);
      return;
    }

    await saveExtendedSettings(ext, user?.id);

    if (!user) {
      setIsSaving(false);
      confirmSaveAndGoBack(
        customSuccessMessage || "Preferências locais salvas com sucesso!",
      );
      return;
    }

    const mergedSocials = buildMergedSocialsPayload();

    const result = await updateProfileData({
      full_name: name.trim(),
      username: cleanUsername || authProfile?.username || "user",
      bio: bio.trim(),
      avatar_url: avatarUrl.trim(),
      banner_url: bannerUrl.trim(),
      email: email.trim(),
      phone: phone.trim(),
      is_linked_google: isLinkedGoogle,
      is_linked_apple: isLinkedApple,
      profile_visibility: profileVisibility,
      email_notif: emailNotif,
      community_notif: communityNotif,
      releases_notif: releasesNotif,
      theme_preference: isDark ? "dark" : "light",
      socials: mergedSocials,
    });

    if (!result.success) {
      const errMsg = String(result.error?.message || "");
      if (
        errMsg.toLowerCase().includes("unique") ||
        errMsg.toLowerCase().includes("username")
      ) {
        setErrorMessage("Este @username já está em uso. Escolha outro.");
      } else {
        setErrorMessage("Houve um erro ao salvar suas alterações no servidor.");
      }
      setIsSaving(false);
      return;
    }

    setIsSaving(false);
    confirmSaveAndGoBack(customSuccessMessage || t("common.savedMessage"));
  };

  const handleSaveLocalSection = async (customSuccessMessage?: string) => {
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await saveExtendedSettings(ext, user?.id);
      if (user && activeSection === "security") {
        await supabase.auth
          .updateUser({
            data: {
              login_alerts: ext.loginAlerts,
              suspicious_login_approval: ext.suspiciousLoginApproval,
              two_factor_enabled: ext.twoFactorEnabled,
            },
          })
          .catch(() => {});
      }
      if (user && activeSection === "appearance") {
        await updateProfileData({
          theme_preference: isDark ? "dark" : "light",
        }).catch(() => {});
      }
      confirmSaveAndGoBack(customSuccessMessage || t("common.savedMessage"));
    } finally {
      setIsSaving(false);
    }
  };

  const handleUpdatePassword = async () => {
    setErrorMessage(null);
    if (!user) {
      setErrorMessage("Faça login para alterar sua senha.");
      return;
    }
    if (newPassword.trim().length < 6) {
      setErrorMessage("A nova senha deve ter pelo menos 6 caracteres.");
      return;
    }
    if (newPassword.trim() !== confirmPassword.trim()) {
      setErrorMessage("A confirmação da nova senha não coincide.");
      return;
    }

    setIsSaving(true);
    try {
      // Se o usuário informou a senha atual e tem e-mail, valida a credencial atual
      if (currentPassword.trim().length > 0 && (user.email || email.trim())) {
        const { error: verifyErr } = await supabase.auth.signInWithPassword({
          email: user.email || email.trim(),
          password: currentPassword.trim(),
        });
        if (verifyErr) {
          setErrorMessage("A senha atual informada está incorreta.");
          return;
        }
      }

      const { error: passError } = await supabase.auth.updateUser({
        password: newPassword.trim(),
      });
      if (passError) {
        setErrorMessage(
          "Não foi possível atualizar a senha: " + passError.message,
        );
        return;
      }
      setNewPassword("");
      setConfirmPassword("");
      setCurrentPassword("");
      confirmSaveAndGoBack("Senha atualizada com sucesso!");
    } finally {
      setIsSaving(false);
    }
  };

  // ==========================
  // HANDLERS 2FA E ALERTAS DE LOGIN
  // ==========================
  const handleToggleTwoFactor = async (nextVal: boolean) => {
    if (!user) {
      setErrorMessage(
        "Faça login para gerenciar a autenticação em dois fatores.",
      );
      return;
    }
    setErrorMessage(null);

    if (nextVal) {
      setTwoFactorLoading(true);
      setTwoFactorError(null);
      setTwoFactorCode("");
      const enrollment = await startTwoFactorEnrollment(
        email || user.email || "",
      );
      setTwoFactorLoading(false);

      if (!enrollment.ok || !enrollment.method) {
        setErrorMessage(enrollment.error || "Não foi possível iniciar o 2FA.");
        return;
      }

      setTwoFactorSetupData({
        method: enrollment.method,
        factorId: enrollment.factorId,
        secret: enrollment.secret,
        email: enrollment.email || email || user.email || "",
      });
      setIsTwoFactorModalOpen(true);
    } else {
      const performDisable = async () => {
        setTwoFactorLoading(true);
        const res = await disableTwoFactor(user.id);
        setTwoFactorLoading(false);
        if (!res.ok) {
          setErrorMessage(res.error || "Não foi possível desativar o 2FA.");
          return;
        }
        setTwoFactorMethod(null);
        updateExt("twoFactorEnabled", false);
        showToast("Autenticação em dois fatores desativada.");
      };

      if (Platform.OS === "web") {
        if (
          typeof window !== "undefined" &&
          window.confirm(
            "Deseja realmente desativar a autenticação em dois fatores (2FA)?",
          )
        ) {
          await performDisable();
        }
        return;
      }

      showConfirmDialog({
        title: tr("Desativar 2FA"),
        message: tr(
          "Deseja realmente desativar a autenticação em dois fatores da sua conta?",
        ),
        confirmLabel: tr("Desativar"),
        cancelLabel: tr("Cancelar"),
        destructive: true,
        onConfirm: () => {
          void performDisable();
        },
      });
    }
  };

  const handleConfirmTwoFactorCode = async () => {
    if (!twoFactorSetupData) return;
    setTwoFactorError(null);
    setTwoFactorLoading(true);
    const res = await verifyTwoFactorEnrollment({
      userId: user?.id,
      method: twoFactorSetupData.method,
      factorId: twoFactorSetupData.factorId,
      email: twoFactorSetupData.email,
      code: twoFactorCode,
    });
    setTwoFactorLoading(false);

    if (!res.ok) {
      setTwoFactorError(res.error || "Código inválido.");
      return;
    }

    setTwoFactorMethod(twoFactorSetupData.method);
    setIsTwoFactorModalOpen(false);
    setTwoFactorSetupData(null);
    setTwoFactorCode("");
    updateExt("twoFactorEnabled", true);
    showToast("Autenticação em dois fatores (2FA) ativada com sucesso!");
  };

  const handleTestLoginAlertEmail = async () => {
    if (!user) return;
    const targetEmail = (email || user.email || "").trim();
    if (!targetEmail) {
      setErrorMessage(
        "Cadastre um e-mail na seção Conta & Conexões para receber alertas.",
      );
      return;
    }
    setSendingTestAlert(true);
    setErrorMessage(null);
    const res = await sendTestLoginAlertEmail(user.id, targetEmail);
    setSendingTestAlert(false);
    if (!res.ok) {
      setErrorMessage(
        res.error || "Não foi possível enviar o alerta de teste.",
      );
      return;
    }
    showToast(`Alerta de atividade de login registrado para ${targetEmail}!`);
  };

  const handleToggleGoogleProvider = async () => {
    if (!user) {
      Alert.alert("Conta", "Faça login para vincular sua conta Google.");
      return;
    }
    if (isLinkedGoogle) {
      setIsLinkedGoogle(false);
      await updateProfileData({ is_linked_google: false });
      showToast("Conta Google desvinculada das preferências do perfil.");
      return;
    }

    const res = await signInWithOAuthProvider("google");
    if (res.success) {
      setIsLinkedGoogle(true);
      await updateProfileData({ is_linked_google: true });
      showToast("Conta Google conectada com sucesso!");
    } else if (!res.canceled && res.error) {
      setErrorMessage(res.error);
    }
  };

  const handleChangeTheme = (dark: boolean) => {
    triggerHaptic(10);
    setDarkMode(dark);
    if (user) {
      updateProfileData({ theme_preference: dark ? "dark" : "light" }).catch(
        () => {},
      );
    }
  };

  const handleSignOutOtherSessions = async () => {
    if (!user) {
      Alert.alert("Sessão", "Faça login para gerenciar sessões ativas.");
      return;
    }
    const { error } = await supabase.auth.signOut({ scope: "others" });
    if (error) {
      Alert.alert(
        "Erro",
        "Não foi possível encerrar outras sessões: " + error.message,
      );
    } else {
      showToast("Outras sessões conectadas foram encerradas.");
    }
  };

  const handleClearCache = async () => {
    setIsClearingCache(true);
    const removed = await clearTemporaryCache();
    const remaining = await getTemporaryCacheCount();
    setCacheCount(remaining);
    setIsClearingCache(false);
    showToast(
      removed > 0
        ? `Cache limpo (${removed} itens temporários e cache de imagens removidos).`
        : "Cache de imagens e dados temporários limpo com sucesso!",
    );
  };

  const handleAddListTag = async (
    raw: string,
    listKey: "blockedUsers" | "mutedUsers" | "mutedWords",
    clearInput: () => void,
    prefixAt = false,
  ) => {
    const cleaned = raw.trim().replace(/^@+/, "").toLowerCase();
    if (!cleaned) return;
    const formatted = prefixAt ? `@${cleaned}` : cleaned;
    const current = ext[listKey];
    const nextList = current.some(
      (x) => x.toLowerCase() === formatted.toLowerCase(),
    )
      ? current
      : [formatted, ...current];
    const nextExt = { ...ext, [listKey]: nextList };
    setExt(nextExt);
    clearInput();
    triggerHaptic(10);

    if (listKey === "blockedUsers") {
      await saveExtendedSettings(nextExt, user?.id);
      if (user?.id) {
        const target = await getProfileByUsername(cleaned);
        if (target?.id && target.id !== user.id) {
          await blockUser(user.id, target.id, target.username);
        }
      }
      showToast(`${formatted} adicionado à lista de bloqueios.`);
    } else if (listKey === "mutedUsers" || listKey === "mutedWords") {
      await saveExtendedSettings(nextExt, user?.id);
      notifyCatalogUpdated();
      showToast(
        listKey === "mutedUsers"
          ? `${formatted} silenciado no seu feed.`
          : `Termo "${formatted}" adicionado aos filtros.`,
      );
    }
  };

  const handleRemoveListTag = async (
    item: string,
    listKey: "blockedUsers" | "mutedUsers" | "mutedWords",
  ) => {
    const nextList = ext[listKey].filter((x) => x !== item);
    const nextExt = { ...ext, [listKey]: nextList };
    setExt(nextExt);
    triggerHaptic(8);

    if (listKey === "blockedUsers") {
      await saveExtendedSettings(nextExt, user?.id);
      if (user?.id) {
        const cleaned = item.trim().replace(/^@+/, "").toLowerCase();
        const target = await getProfileByUsername(cleaned);
        if (target?.id) {
          await unblockUser(user.id, target.id, target.username);
        }
      }
    } else if (listKey === "mutedUsers" || listKey === "mutedWords") {
      await saveExtendedSettings(nextExt, user?.id);
      notifyCatalogUpdated();
    }
  };

  const handleExportData = async () => {
    setIsExportingData(true);
    try {
      const [userReviews, userFavs, userLists, userFriends] = user?.id
        ? await Promise.all([
            getUserReviews({ userId: user.id }),
            getUserFavoriteAlbums({ userId: user.id }),
            getUserListsFromSupabase({ userId: user.id }),
            getUserFriends({ userId: user.id }),
          ])
        : [[], [], [], []];

      const exportPayload = {
        exportedAt: new Date().toISOString(),
        app: "Musicpostr",
        profile: authProfile || { username, full_name: name, email },
        settings: ext,
        reviews: userReviews,
        favorites: userFavs,
        lists: userLists,
        friends: userFriends,
      };

      const jsonText = JSON.stringify(exportPayload, null, 2);

      if (Platform.OS === "web" && typeof document !== "undefined") {
        const blob = new Blob([jsonText], { type: "application/json" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = `musicpostr-dados-${username || "usuario"}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        showToast("Arquivo JSON exportado com sucesso!");
        return;
      }

      await Share.share({
        title: "Meus dados do Musicpostr (LGPD)",
        message: jsonText,
      });
      showToast("Exportação de dados concluída!");
    } catch {
      Alert.alert("Erro", "Não foi possível exportar seus dados agora.");
    } finally {
      setIsExportingData(false);
    }
  };

  const handleSignOutAndGo = async (
    target: "/login" | "/register" = "/login",
  ) => {
    await signOut();
    setTimeout(() => {
      router.replace(target as any);
    }, 60);
  };

  const handleDangerAction = (type: "deactivate" | "delete") => {
    const isDelete = type === "delete";
    const message = isDelete
      ? "Esta ação remove suas avaliações, publicações, listas, favoritos e amizades de forma irreversível e encerra sua sessão. Deseja prosseguir?"
      : "Seu perfil ficará privado e sua sessão será encerrada até que você faça login novamente. Deseja desativar agora?";

    const executeAction = async () => {
      try {
        if (user?.id) {
          if (isDelete) {
            await Promise.all([
              supabase.from("feed_posts").delete().eq("user_id", user.id),
              supabase.from("album_reviews").delete().eq("user_id", user.id),
              supabase
                .from("user_favorite_albums")
                .delete()
                .eq("user_id", user.id),
              supabase
                .from("user_followed_artists")
                .delete()
                .eq("user_id", user.id),
              supabase.from("user_lists").delete().eq("user_id", user.id),
              supabase
                .from("friendships")
                .delete()
                .or(`user_id.eq.${user.id},friend_id.eq.${user.id}`),
            ]);
            await clearUserLocalData(user.id);
          } else {
            await updateProfileData({ profile_visibility: "private" });
          }
        }
        await handleSignOutAndGo("/login");
      } catch {
        Alert.alert(
          "Erro",
          "Não foi possível concluir esta ação. Tente novamente.",
        );
      }
    };

    showConfirmDialog({
      title: isDelete
        ? tr("Excluir Conta Permanentemente")
        : tr("Desativar Conta Temporariamente"),
      message: tr(message),
      confirmLabel: isDelete ? tr("Excluir Agora") : tr("Desativar"),
      cancelLabel: tr("Cancelar"),
      destructive: true,
      onConfirm: () => {
        void executeAction();
      },
    });
  };

  const filteredHubItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return hubItems;
    return hubItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.includes(q),
    );
  }, [searchQuery, hubItems]);

  const appVersion = Constants.expoConfig?.version || "1.2.0";
  const deviceLabel =
    [Device.brand, Device.modelName].filter(Boolean).join(" ") ||
    (Platform.OS === "web" ? "Navegador Web" : "Dispositivo Atual");
  const osLabel =
    [Device.osName, Device.osVersion].filter(Boolean).join(" ") || Platform.OS;

  const getBadgeForItem = (
    id: Exclude<SettingsSection, "hub">,
  ): string | undefined => {
    switch (id) {
      case "privacy":
        return profileVisibility === "public"
          ? t("common.public")
          : t("common.private");
      case "security":
        return ext.twoFactorEnabled ? t("settings.badge.2faActive") : undefined;
      case "moderation": {
        const total =
          ext.blockedUsers.length +
          ext.mutedUsers.length +
          ext.mutedWords.length;
        return total > 0 ? `${total}` : undefined;
      }
      case "appearance":
        return isDark ? t("settings.badge.dark") : t("settings.badge.light");
      case "notifications":
        return ext.pushNotifEnabled
          ? t("settings.badge.notifActive")
          : t("settings.badge.notifPaused");
      default:
        return undefined;
    }
  };

  const getIconForItem = (
    id: Exclude<SettingsSection, "hub">,
  ): { icon: React.ReactNode; bg: string; gradient: [string, string] } => {
    switch (id) {
      case "profile":
        return {
          icon: <UserCircle2 size={17} color="#ffffff" />,
          bg: "rgba(99, 102, 241, 0.14)",
          gradient: ["#6366f1", "#8b5cf6"],
        };
      case "account":
        return {
          icon: <KeyRound size={16} color="#ffffff" />,
          bg: "rgba(16, 185, 129, 0.14)",
          gradient: ["#10b981", "#06b6d4"],
        };
      case "security":
        return {
          icon: <ShieldCheck size={17} color="#ffffff" />,
          bg: "rgba(245, 158, 11, 0.14)",
          gradient: ["#f59e0b", "#f97316"],
        };
      case "privacy":
        return {
          icon: <LockKeyhole size={16} color="#ffffff" />,
          bg: "rgba(6, 182, 212, 0.14)",
          gradient: ["#06b6d4", "#3b82f6"],
        };
      case "moderation":
        return {
          icon: <EyeOff size={16} color="#ffffff" />,
          bg: "rgba(244, 63, 94, 0.14)",
          gradient: ["#f43f5e", "#fb7185"],
        };
      case "notifications":
        return {
          icon: <BellRing size={16} color="#ffffff" />,
          bg: "rgba(249, 115, 22, 0.14)",
          gradient: ["#f97316", "#ec4899"],
        };
      case "appearance":
        return {
          icon: <Sparkles size={16} color="#ffffff" />,
          bg: "rgba(168, 85, 247, 0.14)",
          gradient: ["#a855f7", "#ec4899"],
        };
      case "data_about":
        return {
          icon: <HardDrive size={16} color="#ffffff" />,
          bg: "rgba(14, 165, 233, 0.14)",
          gradient: ["#0ea5e9", "#6366f1"],
        };
    }
  };

  const renderFeedbackBanners = () => (
    <>
      {errorMessage && (
        <View
          style={[
            styles.feedbackBanner,
            {
              backgroundColor: `${colors.destructive}18`,
              borderColor: `${colors.destructive}45`,
            },
          ]}
        >
          <AlertTriangle size={16} color={colors.destructive} />
          <Text
            style={{
              fontSize: 12,
              fontWeight: "700",
              color: colors.destructive,
              flex: 1,
            }}
          >
            {tr(errorMessage)}
          </Text>
        </View>
      )}
    </>
  );

  const renderSaveButton = (
    label = t("common.save"),
    onPress: () => void = () => void handleSaveProfileAndAccount(),
  ) => (
    <TouchableOpacity
      onPress={onPress}
      disabled={isSaving}
      style={[
        styles.saveBtn,
        { backgroundColor: isSaving ? colors.muted : colors.primary },
      ]}
      activeOpacity={0.85}
    >
      {isSaving ? (
        <ActivityIndicator size="small" color="#fff" />
      ) : (
        <Save size={16} color="#fff" />
      )}
      <Text style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}>
        {isSaving ? t("common.saving") : tr(label)}
      </Text>
    </TouchableOpacity>
  );

  // ==========================
  // HUB PRINCIPAL
  // ==========================
  const renderHub = () => {
    const groups: { key: HubItemDef["group"]; label: string }[] = [
      { key: "account", label: t("settings.group.account") },
      { key: "privacy", label: t("settings.group.privacy") },
      { key: "experience", label: t("settings.group.experience") },
    ];

    return (
      <>
        <PageHeader
          title={t("settings.title")}
          onBack={() => safeGoBack("/(tabs)/profile")}
          backLabel={t("settings.backToProfile")}
        />

        {renderFeedbackBanners()}

        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Search size={16} color={colors.mutedForeground} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder={t("settings.searchPlaceholder")}
            placeholderTextColor={colors.mutedForeground}
            style={[styles.searchInput, { color: colors.foreground }]}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery("")}>
              <X size={16} color={colors.mutedForeground} />
            </TouchableOpacity>
          )}
        </View>

        {!searchQuery && (
          <TouchableOpacity
            onPress={() => openSection("profile")}
            activeOpacity={0.8}
            style={[
              styles.profileSummaryCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            {avatarUrl ? (
              <Image
                source={{ uri: avatarUrl }}
                style={styles.summaryAvatar}
                contentFit="cover"
              />
            ) : (
              <View
                style={[
                  styles.summaryAvatar,
                  {
                    backgroundColor: `${colors.primary}25`,
                    alignItems: "center",
                    justifyContent: "center",
                  },
                ]}
              >
                <User size={22} color={colors.primary} />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Text
                  style={{
                    fontSize: 15,
                    fontWeight: "800",
                    color: colors.foreground,
                  }}
                  numberOfLines={1}
                >
                  {name || t("common.visitor")}
                </Text>
                <View
                  style={[
                    styles.miniPill,
                    {
                      backgroundColor:
                        profileVisibility === "public"
                          ? `${colors.emerald}20`
                          : `${colors.amber}20`,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 9.5,
                      fontWeight: "800",
                      color:
                        profileVisibility === "public"
                          ? colors.emerald
                          : colors.amber,
                    }}
                  >
                    {profileVisibility === "public"
                      ? t("common.public").toUpperCase()
                      : t("common.private").toUpperCase()}
                  </Text>
                </View>
              </View>
              <Text
                style={{ fontSize: 12, color: colors.mutedForeground }}
                numberOfLines={1}
              >
                @{username || "sem-username"} • {email || tr("Não autenticado")}
              </Text>
            </View>
            <ChevronRight size={18} color={colors.mutedForeground} />
          </TouchableOpacity>
        )}

        {!searchQuery && (
          <TouchableOpacity
            onPress={() => {
              triggerHaptic(10);
              router.push("/musicpro" as any);
            }}
            activeOpacity={0.82}
            style={[
              styles.profileSummaryCard,
              {
                backgroundColor: isDark ? "#1f1706" : "#fffbeb",
                borderColor: "rgba(251, 191, 36, 0.55)",
              },
            ]}
          >
            <View
              style={{
                width: 38,
                height: 38,
                borderRadius: 12,
                backgroundColor: "rgba(251, 191, 36, 0.18)",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Crown size={19} color="#fbbf24" fill="#fbbf24" />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Text
                  style={{
                    fontSize: 14.5,
                    fontWeight: "800",
                    color: isDark ? "#fde68a" : "#78350f",
                  }}
                >
                  Musicpro
                </Text>
                <View
                  style={{
                    paddingHorizontal: 7,
                    paddingVertical: 2,
                    borderRadius: 999,
                    backgroundColor: ext.isPro
                      ? "rgba(16, 185, 129, 0.2)"
                      : "rgba(251, 191, 36, 0.22)",
                  }}
                >
                  <Text
                    style={{
                      fontSize: 9.5,
                      fontWeight: "800",
                      color: ext.isPro ? "#10b981" : "#f59e0b",
                    }}
                  >
                    {ext.isPro ? tr("ATIVO") : "PRO"}
                  </Text>
                </View>
              </View>
              <Text
                style={{
                  fontSize: 11.5,
                  color: isDark ? "#d4d4d8" : "#92400e",
                }}
                numberOfLines={1}
              >
                {ext.isPro
                  ? tr("Cores, ícone, status e limites ilimitados")
                  : tr("Desbloqueie superfãs, listas, cores e mais")}
              </Text>
            </View>
            <ChevronRight size={16} color="#f59e0b" />
          </TouchableOpacity>
        )}

        {filteredHubItems.length === 0 ? (
          <SettingsSectionCard>
            <Text
              style={{
                fontSize: 13,
                color: colors.mutedForeground,
                textAlign: "center",
                paddingVertical: 12,
              }}
            >
              {t("settings.noResults", { query: searchQuery })}
            </Text>
          </SettingsSectionCard>
        ) : (
          groups.map((grp) => {
            const items = filteredHubItems.filter(
              (i) =>
                i.group === grp.key &&
                (Boolean(searchQuery) || i.id !== "profile"),
            );
            if (items.length === 0) return null;
            return (
              <View key={grp.key} style={{ gap: 8 }}>
                <Text
                  style={[styles.groupLabel, { color: colors.mutedForeground }]}
                >
                  {grp.label}
                </Text>
                <View
                  style={[
                    styles.menuCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  {items.map((item, idx) => {
                    const visual = getIconForItem(item.id);
                    return (
                      <SettingsMenuRow
                        key={item.id}
                        icon={visual.icon}
                        iconGradient={visual.gradient}
                        title={item.title}
                        subtitle={searchQuery ? item.subtitle : undefined}
                        badge={getBadgeForItem(item.id)}
                        showDivider={idx < items.length - 1}
                        onPress={() => openSection(item.id)}
                      />
                    );
                  })}
                </View>
              </View>
            );
          })
        )}

        {!searchQuery && (
          <View style={{ gap: 8 }}>
            <Text
              style={[styles.groupLabel, { color: colors.mutedForeground }]}
            >
              {t("settings.group.session")}
            </Text>
            <View
              style={[
                styles.menuCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <SettingsMenuRow
                icon={<ArrowLeftRight size={16} color="#ffffff" />}
                iconGradient={["#3b82f6", "#06b6d4"]}
                title={t("settings.session.switchAccount")}
                onPress={() => {
                  void handleSignOutAndGo("/login");
                }}
              />
              <SettingsMenuRow
                icon={<UserPlus size={16} color="#ffffff" />}
                iconGradient={["#10b981", "#14b8a6"]}
                title={t("settings.session.registerAccount")}
                onPress={() => {
                  void handleSignOutAndGo("/register");
                }}
              />
              <SettingsMenuRow
                icon={<LogOut size={16} color="#ffffff" />}
                iconGradient={["#ef4444", "#f43f5e"]}
                title={t("settings.session.signOut")}
                destructive
                showDivider={false}
                onPress={() => {
                  void handleSignOutAndGo("/login");
                }}
              />
            </View>
          </View>
        )}

        <Text style={[styles.footerNote, { color: colors.mutedForeground }]}>
          Musicpostr v{appVersion} • {deviceLabel}
        </Text>
      </>
    );
  };

  // ==========================
  // 1. PERFIL & IDENTIDADE
  // ==========================
  const renderProfileSection = () => {
    const connectedSocialsCount = SOCIAL_KEYS.filter((k) =>
      Boolean(socialHandles[k]?.trim()),
    ).length;
    const pronounSuggestions = ["ele/dele", "ela/dela", "elu/delu"];

    return (
      <>
        <SettingsSubHeader
          title={t("settings.hub.profile.title")}
          icon={getIconForItem("profile").icon}
          iconGradient={getIconForItem("profile").gradient}
          onBack={() => openSection("hub")}
          backLabel={t("settings.allSettings")}
        />
        {renderFeedbackBanners()}

        {/* Hero Interativo do Perfil (Capa + Avatar sobreposto + Identidade ao vivo) */}
        <View
          style={{
            borderRadius: 18,
            overflow: "hidden",
            backgroundColor: colors.card,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          {/* Banner clicável */}
          <View
            style={{
              height: 124,
              backgroundColor: colors.secondary,
              position: "relative",
            }}
          >
            {bannerUrl ? (
              <Image
                source={{ uri: bannerUrl }}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
              />
            ) : null}
            <View
              style={{
                position: "absolute",
                inset: 0,
                backgroundColor: "rgba(9, 9, 11, 0.32)",
              }}
            />
            {uploadingMedia === "banner" ? (
              <View
                style={{
                  position: "absolute",
                  inset: 0,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: "rgba(0,0,0,0.45)",
                }}
              >
                <ActivityIndicator size="small" color="#fff" />
              </View>
            ) : (
              <View
                style={{
                  position: "absolute",
                  right: 10,
                  top: 10,
                  flexDirection: "row",
                  gap: 6,
                }}
              >
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic(8);
                    handleUploadProfilePhoto("banner", "library");
                  }}
                  disabled={!user || uploadingMedia !== null}
                  activeOpacity={0.82}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 999,
                    backgroundColor: "rgba(9,9,11,0.78)",
                    borderWidth: 1,
                    borderColor: "rgba(255,255,255,0.22)",
                  }}
                >
                  <ImageIcon size={12} color="#fff" />
                  <Text
                    style={{ color: "#fff", fontSize: 11, fontWeight: "700" }}
                  >
                    {t("settings.profile.bannerGallery")}
                  </Text>
                </TouchableOpacity>
                {Platform.OS !== "web" && (
                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic(8);
                      handleUploadProfilePhoto("banner", "camera");
                    }}
                    disabled={!user || uploadingMedia !== null}
                    activeOpacity={0.82}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      paddingHorizontal: 9,
                      paddingVertical: 6,
                      borderRadius: 999,
                      backgroundColor: "rgba(9,9,11,0.78)",
                      borderWidth: 1,
                      borderColor: "rgba(255,255,255,0.22)",
                    }}
                  >
                    <Camera size={12} color="#fff" />
                  </TouchableOpacity>
                )}
              </View>
            )}
          </View>

          {/* Avatar sobreposto + ações + resumo ao vivo */}
          <View
            style={{
              paddingHorizontal: 14,
              paddingBottom: 14,
              marginTop: -36,
              gap: 10,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-end",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <TouchableOpacity
                onPress={() => {
                  triggerHaptic(8);
                  handleUploadProfilePhoto("avatar", "library");
                }}
                disabled={!user || uploadingMedia !== null}
                activeOpacity={0.85}
                style={{ position: "relative" }}
              >
                <View
                  style={{
                    width: 74,
                    height: 74,
                    borderRadius: 37,
                    overflow: "hidden",
                    backgroundColor: colors.secondary,
                    borderWidth: 3,
                    borderColor: colors.card,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  {avatarUrl ? (
                    <Image
                      source={{ uri: avatarUrl }}
                      style={{ width: "100%", height: "100%" }}
                      contentFit="cover"
                    />
                  ) : (
                    <User size={26} color={colors.mutedForeground} />
                  )}
                  {uploadingMedia === "avatar" && (
                    <View
                      style={{
                        position: "absolute",
                        inset: 0,
                        backgroundColor: "rgba(0,0,0,0.55)",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <ActivityIndicator size="small" color="#fff" />
                    </View>
                  )}
                </View>
                <View
                  style={{
                    position: "absolute",
                    right: 0,
                    bottom: 0,
                    width: 24,
                    height: 24,
                    borderRadius: 12,
                    backgroundColor: colors.primary,
                    borderWidth: 2,
                    borderColor: colors.card,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Camera size={11} color="#fff" />
                </View>
              </TouchableOpacity>

              <View style={{ flexDirection: "row", gap: 6, paddingBottom: 2 }}>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic(8);
                    handleUploadProfilePhoto("avatar", "library");
                  }}
                  disabled={!user || uploadingMedia !== null}
                  activeOpacity={0.82}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 5,
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: colors.primary,
                  }}
                >
                  <ImageIcon size={12} color="#fff" />
                  <Text
                    style={{ color: "#fff", fontSize: 11.5, fontWeight: "800" }}
                  >
                    {t("settings.profile.gallery")}
                  </Text>
                </TouchableOpacity>
                {Platform.OS !== "web" && (
                  <TouchableOpacity
                    onPress={() => {
                      triggerHaptic(8);
                      handleUploadProfilePhoto("avatar", "camera");
                    }}
                    disabled={!user || uploadingMedia !== null}
                    activeOpacity={0.82}
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 5,
                      paddingHorizontal: 10,
                      paddingVertical: 7,
                      borderRadius: 10,
                      backgroundColor: colors.secondary,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Camera size={12} color={colors.foreground} />
                    <Text
                      style={{
                        color: colors.foreground,
                        fontSize: 11.5,
                        fontWeight: "800",
                      }}
                    >
                      {t("settings.profile.camera")}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>

            <View style={{ gap: 2 }}>
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "900",
                  color: colors.foreground,
                }}
                numberOfLines={1}
              >
                {name.trim() || tr("Seu nome público")}
              </Text>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 6,
                }}
              >
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: "700",
                    color: colors.primary,
                  }}
                >
                  @{username.trim() || "usuario"}
                </Text>
                {Boolean(ext.pronouns?.trim()) && (
                  <View
                    style={{
                      paddingHorizontal: 7,
                      paddingVertical: 2,
                      borderRadius: 999,
                      backgroundColor: colors.secondary,
                      borderWidth: 1,
                      borderColor: colors.border,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 10.5,
                        fontWeight: "700",
                        color: colors.mutedForeground,
                      }}
                    >
                      {ext.pronouns.trim()}
                    </Text>
                  </View>
                )}
                {Boolean(ext.location?.trim()) && (
                  <Text
                    style={{ fontSize: 11.5, color: colors.mutedForeground }}
                    numberOfLines={1}
                  >
                    • {ext.location.trim()}
                  </Text>
                )}
              </View>
            </View>
          </View>
        </View>

        <SettingsSectionCard title={t("settings.profile.basicInfo")}>
          <SettingsInputField
            label={t("settings.profile.displayName")}
            value={name}
            onChangeText={setName}
            placeholder="Seu nome público"
            maxLength={60}
          />
          <SettingsInputField
            label={t("settings.profile.username")}
            value={username}
            onChangeText={setUsername}
            placeholder="seunome"
            autoCapitalize="none"
            maxLength={30}
          />
          <View style={{ gap: 6 }}>
            <SettingsInputField
              label={t("settings.profile.pronouns")}
              value={ext.pronouns}
              onChangeText={(val) => updateExt("pronouns", val)}
              placeholder="Ex: ele/dele, ela/dela, elu/delu"
              maxLength={30}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
              {pronounSuggestions.map((p) => {
                const active = ext.pronouns.trim().toLowerCase() === p;
                return (
                  <TouchableOpacity
                    key={p}
                    onPress={() => {
                      triggerHaptic(6);
                      updateExt("pronouns", active ? "" : p);
                    }}
                    activeOpacity={0.8}
                    style={{
                      paddingHorizontal: 10,
                      paddingVertical: 5,
                      borderRadius: 999,
                      backgroundColor: active
                        ? `${colors.primary}20`
                        : colors.secondary,
                      borderWidth: 1,
                      borderColor: active ? colors.primary : colors.border,
                    }}
                  >
                    <Text
                      style={{
                        fontSize: 11,
                        fontWeight: active ? "800" : "600",
                        color: active ? colors.primary : colors.mutedForeground,
                      }}
                    >
                      {p}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
          <SettingsInputField
            label={t("settings.profile.location")}
            value={ext.location}
            onChangeText={(val) => updateExt("location", val)}
            placeholder="Ex: São Paulo, BR"
            maxLength={60}
          />
          <View style={{ gap: 4 }}>
            <SettingsInputField
              label={t("settings.profile.bio")}
              value={bio}
              onChangeText={setBio}
              placeholder="Fale sobre seus gêneros, artistas e álbuns favoritos..."
              multiline
              maxLength={240}
            />
            <Text
              style={{
                fontSize: 10.5,
                fontWeight: "700",
                color:
                  bio.length >= 220 ? colors.amber : colors.mutedForeground,
                alignSelf: "flex-end",
              }}
            >
              {bio.length}/240
            </Text>
          </View>
        </SettingsSectionCard>

        <SettingsSectionCard
          title={t("settings.profile.socials")}
          subtitle={
            connectedSocialsCount > 0
              ? `${connectedSocialsCount} ${tr(connectedSocialsCount === 1 ? "rede conectada" : "redes conectadas")} • ${t("settings.profile.socialsSub")}`
              : t("settings.profile.socialsSub")
          }
        >
          {SOCIAL_KEYS.map((platformKey) => {
            const def = SOCIAL_PLATFORM_CONFIG[platformKey];
            const val = socialHandles[platformKey] || "";
            return (
              <SettingsPrefixedInputField
                key={platformKey}
                label={def.label}
                leadingIcon={
                  <SocialIcon
                    name={platformKey}
                    url={buildSocialUrl(platformKey, val) || undefined}
                    size={18}
                    color={colors.foreground}
                  />
                }
                value={val}
                placeholder={def.placeholder}
                onChangeText={(text) =>
                  setSocialHandles((prev) => ({
                    ...prev,
                    [platformKey]: extractSocialHandle(platformKey, text),
                  }))
                }
                onOpenLink={() => {
                  const fullUrl = buildSocialUrl(platformKey, val);
                  if (fullUrl) {
                    void openSocialLink(platformKey, fullUrl);
                  }
                }}
              />
            );
          })}
        </SettingsSectionCard>

        {renderSaveButton(t("settings.profile.saveBtn"), () => {
          void handleSaveProfileAndAccount(
            "Perfil e links salvos com sucesso!",
          );
        })}
      </>
    );
  };

  // ==========================
  // 2. CONTA & CONEXÕES
  // ==========================
  const renderAccountSection = () => (
    <>
      <SettingsSubHeader
        title={t("settings.hub.account.title")}
        icon={getIconForItem("account").icon}
        iconGradient={getIconForItem("account").gradient}
        onBack={() => openSection("hub")}
        backLabel={t("settings.allSettings")}
      />
      {renderFeedbackBanners()}

      <SettingsSectionCard title="Dados de Contato">
        <SettingsInputField
          label="E-mail"
          value={email}
          onChangeText={setEmail}
          keyboardType="email-address"
          autoCapitalize="none"
          placeholder="voce@exemplo.com"
        />
        <SettingsInputField
          label="Telefone"
          value={phone}
          onChangeText={setPhone}
          keyboardType="phone-pad"
          placeholder="+55 (11) 99999-9999"
        />
      </SettingsSectionCard>

      <SettingsSectionCard
        title="Contas Vinculadas"
        subtitle="Conecte provedores de login rápido e plataformas de música."
      >
        {[
          {
            title: "Google",
            desc: "Login rápido com sua conta Google.",
            linked: isLinkedGoogle,
            disabled: false,
            onToggle: () => {
              void handleToggleGoogleProvider();
            },
          },
          {
            title: "Spotify",
            desc: "Importe favoritos e sincronize álbuns ouvidos.",
            linked: false,
            disabled: true,
            onToggle: () => {},
          },
          {
            title: "Last.fm",
            desc: "Sincronize scrobbles e estatísticas de audição.",
            linked: false,
            disabled: true,
            onToggle: () => {},
          },
        ].map((provider, idx) => (
          <View
            key={provider.title}
            style={[
              styles.linkedRow,
              idx > 0 && {
                borderTopWidth: 1,
                borderTopColor: colors.border,
                paddingTop: 12,
              },
              provider.disabled && { opacity: 0.5 },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "700",
                  color: colors.foreground,
                }}
              >
                {provider.title}
              </Text>
              <Text style={{ fontSize: 11, color: colors.mutedForeground }}>
                {tr(provider.desc)}
              </Text>
            </View>
            <TouchableOpacity
              onPress={provider.onToggle}
              disabled={provider.disabled}
              style={[
                styles.outlineBtn,
                {
                  backgroundColor: provider.linked
                    ? `${colors.emerald}18`
                    : colors.secondary,
                  borderColor: provider.linked
                    ? `${colors.emerald}45`
                    : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: "700",
                  color: provider.disabled
                    ? colors.mutedForeground
                    : provider.linked
                      ? colors.emerald
                      : colors.foreground,
                }}
              >
                {provider.disabled
                  ? tr("Em breve")
                  : provider.linked
                    ? t("common.connected")
                    : t("common.connect")}
              </Text>
            </TouchableOpacity>
          </View>
        ))}
      </SettingsSectionCard>

      <SettingsSectionCard title="Detalhes da Conta">
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, { color: colors.mutedForeground }]}>
            {tr("ID da Conta")}
          </Text>
          <Text style={[styles.infoVal, { color: colors.foreground }]}>
            {user?.id
              ? `${user.id.slice(0, 8)}...${user.id.slice(-4)}`
              : t("common.visitor")}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, { color: colors.mutedForeground }]}>
            {tr("Provedor Principal")}
          </Text>
          <Text style={[styles.infoVal, { color: colors.foreground }]}>
            {authProfile?.auth_provider || "email"}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, { color: colors.mutedForeground }]}>
            {tr("Membro desde")}
          </Text>
          <Text style={[styles.infoVal, { color: colors.foreground }]}>
            {authProfile?.created_at
              ? new Date(authProfile.created_at).toLocaleDateString()
              : "—"}
          </Text>
        </View>
      </SettingsSectionCard>

      {renderSaveButton("Salvar Dados da Conta", () => {
        void handleSaveProfileAndAccount("Dados da conta salvos com sucesso!");
      })}
    </>
  );

  // ==========================
  // 3. SEGURANÇA & SESSÕES
  // ==========================
  const renderSecuritySection = () => {
    const registeredEmail = (email || user?.email || "").trim();
    return (
      <>
        <SettingsSubHeader
          title={t("settings.hub.security.title")}
          icon={getIconForItem("security").icon}
          iconGradient={getIconForItem("security").gradient}
          onBack={() => openSection("hub")}
          backLabel={t("settings.allSettings")}
        />
        {renderFeedbackBanners()}

        <SettingsSectionCard title={t("settings.security.changePassword")}>
          <SettingsInputField
            label="Senha Atual"
            value={currentPassword}
            onChangeText={setCurrentPassword}
            secureTextEntry
            placeholder="••••••••"
          />
          <SettingsInputField
            label="Nova Senha"
            value={newPassword}
            onChangeText={setNewPassword}
            secureTextEntry
            placeholder="Mínimo 6 caracteres"
          />
          <SettingsInputField
            label="Confirmar Nova Senha"
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry
            placeholder="Repita a nova senha"
          />
          <TouchableOpacity
            onPress={handleUpdatePassword}
            disabled={isSaving}
            activeOpacity={0.85}
            style={[
              styles.saveBtn,
              { backgroundColor: colors.primary, opacity: isSaving ? 0.7 : 1 },
            ]}
          >
            {isSaving ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <Save size={15} color="#fff" />
            )}
            <Text style={{ color: "#fff", fontSize: 13.5, fontWeight: "800" }}>
              {isSaving
                ? t("common.saving")
                : t("settings.security.updatePasswordBtn")}
            </Text>
          </TouchableOpacity>
        </SettingsSectionCard>

        <SettingsSectionCard
          title={t("settings.security.additionalProtection")}
        >
          <SettingsToggleRow
            title={t("settings.security.twoFactor")}
            subtitle={
              ext.twoFactorEnabled
                ? twoFactorMethod === "totp"
                  ? "Ativo via aplicativo autenticador (TOTP). Código exigido a cada novo login."
                  : `Ativo via código de verificação no e-mail (${registeredEmail || "cadastrado"}).`
                : t("settings.security.twoFactorSub")
            }
            value={ext.twoFactorEnabled}
            onValueChange={(v) => void handleToggleTwoFactor(v)}
            disabled={twoFactorLoading}
            showDivider
          />

          <View style={{ gap: 8 }}>
            <SettingsToggleRow
              title={t("settings.security.loginAlerts")}
              subtitle={
                registeredEmail
                  ? `Alertas de login enviados para ${registeredEmail}.`
                  : t("settings.security.loginAlertsSub")
              }
              value={ext.loginAlerts}
              onValueChange={(v) => updateExt("loginAlerts", v)}
            />
            {ext.loginAlerts && registeredEmail ? (
              <TouchableOpacity
                onPress={() => void handleTestLoginAlertEmail()}
                disabled={sendingTestAlert}
                activeOpacity={0.8}
                style={[
                  styles.outlineBtn,
                  {
                    backgroundColor: `${colors.primary}14`,
                    borderColor: `${colors.primary}40`,
                    height: 36,
                    flexDirection: "row",
                    gap: 6,
                    alignSelf: "flex-start",
                  },
                ]}
              >
                {sendingTestAlert ? (
                  <ActivityIndicator size="small" color={colors.primary} />
                ) : (
                  <Mail size={14} color={colors.primary} />
                )}
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: "700",
                    color: colors.primary,
                  }}
                >
                  {tr("Testar Alerta no E-mail Cadastrado")}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <SettingsDivider />

          <SettingsToggleRow
            title={t("settings.security.suspiciousLogin")}
            subtitle={t("settings.security.suspiciousLoginSub")}
            value={ext.suspiciousLoginApproval}
            onValueChange={(v) => updateExt("suspiciousLoginApproval", v)}
          />
        </SettingsSectionCard>

        <SettingsSectionCard
          title={t("settings.security.devices")}
          icon={<Smartphone size={16} color={colors.primary} />}
        >
          <View
            style={[
              styles.deviceCard,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "800",
                  color: colors.foreground,
                }}
              >
                {deviceLabel}
              </Text>
              <Text style={{ fontSize: 11, color: colors.mutedForeground }}>
                {osLabel} {tr("• Sessão atual ativa agora")}
              </Text>
            </View>
            <View
              style={[
                styles.miniPill,
                { backgroundColor: `${colors.emerald}22` },
              ]}
            >
              <Text
                style={{
                  fontSize: 10,
                  fontWeight: "800",
                  color: colors.emerald,
                }}
              >
                {t("common.active")}
              </Text>
            </View>
          </View>

          {loginHistory.length > 0 && (
            <View style={{ gap: 6, marginTop: 4 }}>
              <Text
                style={{
                  fontSize: 11.5,
                  fontWeight: "700",
                  color: colors.mutedForeground,
                }}
              >
                {tr("Atividades Recentes de Login")}
              </Text>
              {loginHistory.slice(0, 4).map((item) => (
                <View
                  key={item.id}
                  style={[
                    styles.infoRow,
                    {
                      borderTopWidth: 1,
                      borderTopColor: colors.border,
                      paddingTop: 6,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: colors.foreground,
                      }}
                    >
                      {item.deviceName} ({item.osName})
                    </Text>
                    <Text
                      style={{ fontSize: 10.5, color: colors.mutedForeground }}
                    >
                      {new Date(item.timestamp).toLocaleString()}
                      {item.alertSentToEmail
                        ? ` ${tr("• Alerta enviado por e-mail")}`
                        : ""}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          <TouchableOpacity
            onPress={handleSignOutOtherSessions}
            style={[
              styles.outlineBtn,
              {
                backgroundColor: `${colors.destructive}14`,
                borderColor: `${colors.destructive}40`,
                height: 40,
              },
            ]}
          >
            <Text
              style={{
                fontSize: 12,
                fontWeight: "700",
                color: colors.destructive,
              }}
            >
              {t("settings.security.signOutOthers")}
            </Text>
          </TouchableOpacity>
        </SettingsSectionCard>

        {renderSaveButton(t("settings.security.saveBtn"), () => {
          void handleSaveLocalSection(
            "Configurações de segurança salvas com sucesso!",
          );
        })}
      </>
    );
  };

  // ==========================
  // 4. PRIVACIDADE
  // ==========================
  const renderPrivacySection = () => (
    <>
      <SettingsSubHeader
        title={t("settings.hub.privacy.title")}
        icon={getIconForItem("privacy").icon}
        iconGradient={getIconForItem("privacy").gradient}
        onBack={() => openSection("hub")}
        backLabel={t("settings.allSettings")}
      />
      {renderFeedbackBanners()}

      <SettingsSectionCard
        title={t("settings.privacy.accountVisibility")}
        icon={<Globe size={16} color={colors.primary} />}
      >
        <SettingsChoiceGroup
          value={profileVisibility}
          onChange={setProfileVisibility}
          options={[
            {
              value: "public",
              label: t("settings.privacy.publicTitle"),
              description: t("settings.privacy.publicDesc"),
            },
            {
              value: "private",
              label: t("settings.privacy.privateTitle"),
              description: t("settings.privacy.privateDesc"),
            },
          ]}
        />
      </SettingsSectionCard>

      <SettingsSectionCard title={t("settings.privacy.interactions")}>
        <SettingsChoiceGroup
          label={t("settings.privacy.whoCanComment")}
          layout="pills"
          value={ext.whoCanComment}
          onChange={(v) => updateExt("whoCanComment", v)}
          options={[
            { value: "everyone", label: t("common.everyone") },
            { value: "friends", label: t("common.friendsOnly") },
            { value: "nobody", label: t("common.nobody") },
          ]}
        />
        <SettingsDivider />
        <SettingsChoiceGroup
          label={t("settings.privacy.whoCanMention")}
          layout="pills"
          value={ext.whoCanMention}
          onChange={(v) => updateExt("whoCanMention", v)}
          options={[
            { value: "everyone", label: t("common.everyone") },
            { value: "friends", label: t("common.friendsOnly") },
            { value: "nobody", label: t("common.nobody") },
          ]}
        />
        <SettingsDivider />
        <SettingsChoiceGroup
          label={t("settings.privacy.whoCanMessage")}
          layout="pills"
          value={ext.whoCanMessage}
          onChange={(v) => updateExt("whoCanMessage", v)}
          options={[
            { value: "everyone", label: t("common.everyone") },
            { value: "friends", label: t("common.friendsOnly") },
            { value: "nobody", label: t("common.nobody") },
          ]}
        />
      </SettingsSectionCard>

      <SettingsSectionCard title={t("settings.privacy.presence")}>
        <SettingsToggleRow
          title={t("settings.privacy.onlineStatus")}
          subtitle={t("settings.privacy.onlineStatusSub")}
          value={ext.showOnlineStatus}
          onValueChange={(v) => updateExt("showOnlineStatus", v)}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.privacy.listeningActivity")}
          subtitle={t("settings.privacy.listeningActivitySub")}
          value={ext.showListeningActivity}
          onValueChange={(v) => updateExt("showListeningActivity", v)}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.privacy.discoverable")}
          subtitle={t("settings.privacy.discoverableSub")}
          value={ext.discoverableByContact}
          onValueChange={(v) => updateExt("discoverableByContact", v)}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.privacy.indexing")}
          subtitle={t("settings.privacy.indexingSub")}
          value={ext.allowSearchEngineIndexing}
          onValueChange={(v) => updateExt("allowSearchEngineIndexing", v)}
        />
      </SettingsSectionCard>

      {renderSaveButton(t("settings.privacy.saveBtn"), () => {
        void handleSaveProfileAndAccount(
          "Preferências de privacidade salvas com sucesso!",
        );
      })}
    </>
  );

  // ==========================
  // 5. MODERAÇÃO & BEM-ESTAR
  // ==========================
  const renderModerationSection = () => (
    <>
      <SettingsSubHeader
        title={t("settings.hub.moderation.title")}
        icon={getIconForItem("moderation").icon}
        iconGradient={getIconForItem("moderation").gradient}
        onBack={() => openSection("hub")}
        backLabel={t("settings.allSettings")}
      />
      {renderFeedbackBanners()}

      <SettingsSectionCard
        title={t("settings.moderation.blocked")}
        icon={<UserX size={16} color={colors.destructive} />}
        subtitle="Usuários bloqueados não podem ver seu perfil nem interagir com você."
      >
        <View style={styles.addTagRow}>
          <TextInput
            value={newBlockedInput}
            onChangeText={setNewBlockedInput}
            placeholder={tr("Adicionar @username para bloquear")}
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            style={[
              styles.addTagInput,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                color: colors.foreground,
              },
            ]}
          />
          <TouchableOpacity
            onPress={() =>
              void handleAddListTag(
                newBlockedInput,
                "blockedUsers",
                () => setNewBlockedInput(""),
                true,
              )
            }
            style={[styles.addTagBtn, { backgroundColor: colors.primary }]}
          >
            <Plus size={16} color="#fff" />
          </TouchableOpacity>
        </View>
        {ext.blockedUsers.length === 0 ? (
          <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
            {tr("Nenhuma conta bloqueada no momento.")}
          </Text>
        ) : (
          <View style={styles.tagWrap}>
            {ext.blockedUsers.map((u) => (
              <TouchableOpacity
                key={u}
                onPress={() => void handleRemoveListTag(u, "blockedUsers")}
                style={[
                  styles.tagChip,
                  {
                    backgroundColor: `${colors.destructive}15`,
                    borderColor: `${colors.destructive}40`,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: "700",
                    color: colors.destructive,
                  }}
                >
                  {u}
                </Text>
                <X size={12} color={colors.destructive} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </SettingsSectionCard>

      <SettingsSectionCard
        title={t("settings.moderation.mutedUsers")}
        subtitle="Oculte publicações e reviews do seu feed sem deixar de seguir."
      >
        <View style={styles.addTagRow}>
          <TextInput
            value={newMutedUserInput}
            onChangeText={setNewMutedUserInput}
            placeholder={tr("Adicionar @username para silenciar")}
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            style={[
              styles.addTagInput,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                color: colors.foreground,
              },
            ]}
          />
          <TouchableOpacity
            onPress={() =>
              void handleAddListTag(
                newMutedUserInput,
                "mutedUsers",
                () => setNewMutedUserInput(""),
                true,
              )
            }
            style={[styles.addTagBtn, { backgroundColor: colors.primary }]}
          >
            <Plus size={16} color="#fff" />
          </TouchableOpacity>
        </View>
        {ext.mutedUsers.length === 0 ? (
          <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
            {tr("Nenhuma conta silenciada.")}
          </Text>
        ) : (
          <View style={styles.tagWrap}>
            {ext.mutedUsers.map((u) => (
              <TouchableOpacity
                key={u}
                onPress={() => void handleRemoveListTag(u, "mutedUsers")}
                style={[
                  styles.tagChip,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: "700",
                    color: colors.foreground,
                  }}
                >
                  {u}
                </Text>
                <X size={12} color={colors.mutedForeground} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </SettingsSectionCard>

      <SettingsSectionCard
        title={t("settings.moderation.mutedWords")}
        icon={<MessageSquareOff size={16} color={colors.amber} />}
        subtitle="Ocultar automaticamente comentários e reviews que contenham estes termos."
      >
        <View style={styles.addTagRow}>
          <TextInput
            value={newMutedWordInput}
            onChangeText={setNewMutedWordInput}
            placeholder={tr("Ex: spoiler, vazamento...")}
            placeholderTextColor={colors.mutedForeground}
            autoCapitalize="none"
            style={[
              styles.addTagInput,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                color: colors.foreground,
              },
            ]}
          />
          <TouchableOpacity
            onPress={() =>
              void handleAddListTag(
                newMutedWordInput,
                "mutedWords",
                () => setNewMutedWordInput(""),
                false,
              )
            }
            style={[styles.addTagBtn, { backgroundColor: colors.primary }]}
          >
            <Plus size={16} color="#fff" />
          </TouchableOpacity>
        </View>
        {ext.mutedWords.length === 0 ? (
          <Text style={{ fontSize: 11.5, color: colors.mutedForeground }}>
            {tr("Nenhum termo silenciado.")}
          </Text>
        ) : (
          <View style={styles.tagWrap}>
            {ext.mutedWords.map((w) => (
              <TouchableOpacity
                key={w}
                onPress={() => void handleRemoveListTag(w, "mutedWords")}
                style={[
                  styles.tagChip,
                  {
                    backgroundColor: `${colors.amber}18`,
                    borderColor: `${colors.amber}45`,
                  },
                ]}
              >
                <Text
                  style={{
                    fontSize: 11.5,
                    fontWeight: "700",
                    color: colors.amber,
                  }}
                >
                  {w}
                </Text>
                <X size={12} color={colors.amber} />
              </TouchableOpacity>
            ))}
          </View>
        )}
      </SettingsSectionCard>

      <SettingsSectionCard title={t("settings.moderation.filters")}>
        <SettingsToggleRow
          title={t("settings.moderation.explicit")}
          subtitle={t("settings.moderation.explicitSub")}
          value={ext.hideExplicitContent}
          onValueChange={(v) => updateExt("hideExplicitContent", v)}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.moderation.spoilers")}
          subtitle={t("settings.moderation.spoilersSub")}
          value={ext.hideReleaseSpoilers}
          onValueChange={(v) => updateExt("hideReleaseSpoilers", v)}
          showDivider
        />
        <SettingsChoiceGroup
          label={t("settings.moderation.dailyLimit")}
          helper={`Tempo ativo hoje: ${dailyUsageMinutes} min`}
          layout="pills"
          value={ext.dailyUsageLimit}
          onChange={(v) => updateExt("dailyUsageLimit", v)}
          options={[
            { value: "off", label: t("common.disabled") },
            { value: "30m", label: "30 min" },
            { value: "1h", label: "1 hora" },
            { value: "2h", label: "2 horas" },
          ]}
        />
      </SettingsSectionCard>

      {renderSaveButton(t("settings.moderation.saveBtn"), () => {
        void handleSaveLocalSection(
          "Configurações de moderação e bem-estar salvas!",
        );
      })}
    </>
  );

  // ==========================
  // 6. NOTIFICAÇÕES (sem Modo Não Perturbe)
  // ==========================
  const renderNotificationsSection = () => (
    <>
      <SettingsSubHeader
        title={t("settings.hub.notifications.title")}
        icon={getIconForItem("notifications").icon}
        iconGradient={getIconForItem("notifications").gradient}
        onBack={() => {
          if (openedDirectlySection === "notifications") {
            safeGoBack("/notifications");
          } else {
            openSection("hub");
          }
        }}
        backLabel={
          openedDirectlySection === "notifications"
            ? t("notifications.title")
            : t("settings.allSettings")
        }
      />
      {renderFeedbackBanners()}

      <SettingsSectionCard title={t("settings.notifications.channels")}>
        <SettingsToggleRow
          title={t("settings.notifications.push")}
          subtitle={t("settings.notifications.pushSub")}
          value={ext.pushNotifEnabled}
          onValueChange={(v) => updateExt("pushNotifEnabled", v)}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.notifications.email")}
          subtitle={t("settings.notifications.emailSub")}
          value={emailNotif}
          onValueChange={setEmailNotif}
        />
      </SettingsSectionCard>

      <SettingsSectionCard title={t("settings.notifications.social")}>
        <SettingsToggleRow
          title={t("settings.notifications.community")}
          subtitle={t("settings.notifications.communitySub")}
          value={communityNotif}
          onValueChange={setCommunityNotif}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.notifications.likes")}
          subtitle={t("settings.notifications.likesSub")}
          value={ext.notifLikes}
          onValueChange={(v) => updateExt("notifLikes", v)}
          disabled={!communityNotif}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.notifications.comments")}
          subtitle={t("settings.notifications.commentsSub")}
          value={ext.notifComments}
          onValueChange={(v) => updateExt("notifComments", v)}
          disabled={!communityNotif}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.notifications.followers")}
          subtitle={t("settings.notifications.followersSub")}
          value={ext.notifNewFollowers}
          onValueChange={(v) => updateExt("notifNewFollowers", v)}
          disabled={!communityNotif}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.notifications.mentions")}
          subtitle={t("settings.notifications.mentionsSub")}
          value={ext.notifMentions}
          onValueChange={(v) => updateExt("notifMentions", v)}
          disabled={!communityNotif}
        />
      </SettingsSectionCard>

      <SettingsSectionCard title={t("settings.notifications.music")}>
        <SettingsToggleRow
          title={t("settings.notifications.releases")}
          subtitle={t("settings.notifications.releasesSub")}
          value={releasesNotif}
          onValueChange={setReleasesNotif}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.notifications.weekly")}
          subtitle={t("settings.notifications.weeklySub")}
          value={ext.notifWeeklyDigest}
          onValueChange={(v) => updateExt("notifWeeklyDigest", v)}
        />
      </SettingsSectionCard>

      {renderSaveButton(t("settings.notifications.saveBtn"), () => {
        void handleSaveProfileAndAccount(
          "Preferências de notificação salvas com sucesso!",
        );
      })}
    </>
  );

  // ==========================
  // 7. APARÊNCIA (Interativa)
  // ==========================
  const renderAppearanceSection = () => (
    <>
      <SettingsSubHeader
        title={t("settings.hub.appearance.title")}
        icon={getIconForItem("appearance").icon}
        iconGradient={getIconForItem("appearance").gradient}
        onBack={() => openSection("hub")}
        backLabel={t("settings.allSettings")}
      />
      {renderFeedbackBanners()}

      {/* Seletor visual de Tema */}
      <SettingsSectionCard title={t("settings.appearance.theme")}>
        <View style={styles.themeRow}>
          <TouchableOpacity
            onPress={() => {
              triggerHaptic(10);
              handleChangeTheme(true);
            }}
            activeOpacity={0.82}
            style={[
              styles.themeOption,
              {
                flexDirection: "column",
                alignItems: "stretch",
                padding: 12,
                gap: 10,
                backgroundColor: isDark
                  ? `${colors.primary}18`
                  : colors.secondary,
                borderColor: isDark ? colors.primary : colors.border,
                borderWidth: isDark ? 1.8 : 1,
              },
            ]}
          >
            {/* Mini mockup escuro */}
            <View
              style={{
                height: 44,
                borderRadius: 10,
                backgroundColor: "#09090b",
                borderWidth: 1,
                borderColor: "#27272a",
                padding: 8,
                justifyContent: "space-between",
              }}
            >
              <View
                style={{
                  width: "55%",
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: "#8b5cf6",
                }}
              />
              <View
                style={{
                  width: "80%",
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: "#3f3f46",
                }}
              />
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Moon
                  size={16}
                  color={isDark ? colors.primary : colors.mutedForeground}
                />
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: "800",
                    color: colors.foreground,
                  }}
                >
                  {t("settings.appearance.darkMode")}
                </Text>
              </View>
              {isDark && <CheckCircle2 size={15} color={colors.primary} />}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => {
              triggerHaptic(10);
              handleChangeTheme(false);
            }}
            activeOpacity={0.82}
            style={[
              styles.themeOption,
              {
                flexDirection: "column",
                alignItems: "stretch",
                padding: 12,
                gap: 10,
                backgroundColor: !isDark
                  ? `${colors.primary}18`
                  : colors.secondary,
                borderColor: !isDark ? colors.primary : colors.border,
                borderWidth: !isDark ? 1.8 : 1,
              },
            ]}
          >
            {/* Mini mockup claro */}
            <View
              style={{
                height: 44,
                borderRadius: 10,
                backgroundColor: "#fafafa",
                borderWidth: 1,
                borderColor: "#e4e4e7",
                padding: 8,
                justifyContent: "space-between",
              }}
            >
              <View
                style={{
                  width: "55%",
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: "#7c3aed",
                }}
              />
              <View
                style={{
                  width: "80%",
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: "#d4d4d8",
                }}
              />
            </View>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 6 }}
              >
                <Sun
                  size={16}
                  color={!isDark ? colors.amber : colors.mutedForeground}
                />
                <Text
                  style={{
                    fontSize: 12.5,
                    fontWeight: "800",
                    color: colors.foreground,
                  }}
                >
                  {t("settings.appearance.lightMode")}
                </Text>
              </View>
              {!isDark && <CheckCircle2 size={15} color={colors.primary} />}
            </View>
          </TouchableOpacity>
        </View>
      </SettingsSectionCard>

      <SettingsSectionCard title={t("settings.appearance.interface")}>
        <SettingsChoiceGroup
          label={t("settings.appearance.activityDisplay")}
          helper={t("settings.appearance.activityDisplayHelper")}
          value={ext.activityCardMode}
          onChange={(v) => {
            triggerHaptic(8);
            updateExt("activityCardMode", v);
          }}
          options={[
            {
              value: "full",
              label: "Padrão",
              description:
                "Atividades exibidas em cards com capa em destaque e bordas arredondadas.",
            },
            {
              value: "social",
              label: "Grande (Rede Social)",
              description:
                "Exibição em modo feed de rede social, de ponta a ponta e separadas por linhas.",
            },
            {
              value: "compact",
              label: "Compacto",
              description:
                "Exibição pequena dos cards de atividade com miniatura para navegar mais rápido.",
            },
          ]}
        />
        <SettingsDivider />
        <SettingsChoiceGroup
          label={t("settings.appearance.imageQuality")}
          layout="pills"
          value={ext.imageQuality}
          onChange={(v) => {
            triggerHaptic(8);
            updateExt("imageQuality", v);
          }}
          options={[
            { value: "auto", label: "Automática" },
            { value: "high", label: "Alta (HD)" },
            { value: "data_saver", label: "Economia de Dados" },
          ]}
        />
      </SettingsSectionCard>

      <SettingsSectionCard title={t("settings.appearance.accessibility")}>
        <SettingsChoiceGroup
          label={t("settings.appearance.language")}
          layout="pills"
          value={ext.language}
          onChange={(v) => {
            triggerHaptic(8);
            updateExt("language", v);
          }}
          options={[
            { value: "pt-BR", label: "Português (BR)" },
            { value: "en-US", label: "English" },
            { value: "es-ES", label: "Español" },
          ]}
        />
        <SettingsDivider />
        <SettingsToggleRow
          title={t("settings.appearance.reduceMotion")}
          subtitle={t("settings.appearance.reduceMotionSub")}
          value={ext.reduceMotion}
          onValueChange={(v) => updateExt("reduceMotion", v)}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.appearance.highContrast")}
          subtitle={t("settings.appearance.highContrastSub")}
          value={ext.highContrast}
          onValueChange={(v) => updateExt("highContrast", v)}
          showDivider
        />
        <SettingsToggleRow
          title={t("settings.appearance.haptics")}
          subtitle={t("settings.appearance.hapticsSub")}
          value={ext.hapticFeedback}
          onValueChange={(v) => updateExt("hapticFeedback", v)}
        />
        {ext.hapticFeedback && (
          <TouchableOpacity
            onPress={() => triggerHaptic(22)}
            activeOpacity={0.8}
            style={{
              alignSelf: "flex-start",
              marginTop: 4,
              paddingHorizontal: 12,
              paddingVertical: 7,
              borderRadius: 999,
              backgroundColor: `${colors.primary}1A`,
              borderWidth: 1,
              borderColor: `${colors.primary}45`,
            }}
          >
            <Text
              style={{
                fontSize: 11.5,
                fontWeight: "700",
                color: colors.primary,
              }}
            >
              {tr("Testar resposta tátil")}
            </Text>
          </TouchableOpacity>
        )}
      </SettingsSectionCard>

      {renderSaveButton(t("settings.appearance.saveBtn"), () => {
        void handleSaveLocalSection(
          "Preferências de aparência e idioma salvas com sucesso!",
        );
      })}
    </>
  );

  // ==========================
  // 8. DADOS, ARMAZENAMENTO & SOBRE
  // ==========================
  const renderDataAboutSection = () => (
    <>
      <SettingsSubHeader
        title={t("settings.hub.data.title")}
        icon={getIconForItem("data_about").icon}
        iconGradient={getIconForItem("data_about").gradient}
        onBack={() => openSection("hub")}
        backLabel={t("settings.allSettings")}
      />
      {renderFeedbackBanners()}

      <SettingsSectionCard title={t("settings.data.storage")}>
        <SettingsMenuRow
          icon={
            isClearingCache ? (
              <ActivityIndicator size="small" color="#f97316" />
            ) : (
              <Trash2 size={17} color="#f97316" />
            )
          }
          iconBg="rgba(249, 115, 22, 0.14)"
          title={t("settings.data.clearCache")}
          badge={cacheCount > 0 ? `${cacheCount}` : undefined}
          onPress={handleClearCache}
        />
        <SettingsMenuRow
          icon={
            isExportingData ? (
              <ActivityIndicator size="small" color="#10b981" />
            ) : (
              <Download size={17} color="#10b981" />
            )
          }
          iconBg="rgba(16, 185, 129, 0.14)"
          title={t("settings.data.export")}
          showDivider={false}
          onPress={handleExportData}
        />
      </SettingsSectionCard>

      <SettingsSectionCard title={t("settings.data.help")}>
        <SettingsMenuRow
          icon={<HelpCircle size={17} color="#6366f1" />}
          iconBg="rgba(99, 102, 241, 0.14)"
          title="Central de Ajuda & Suporte"
          onPress={() =>
            setInfoModal({
              title: "Central de Ajuda & Suporte",
              body: "Precisa de ajuda ou encontrou um problema técnico no Musicpostr? Envie um e-mail para nossa equipe em suporte@musicpostr.app informando seu @username e o ocorrido.",
              actionLabel: "Enviar E-mail ao Suporte",
              onAction: () => {
                void Linking.openURL(
                  `mailto:suporte@musicpostr.app?subject=Suporte%20Musicpostr%20(@${username || "usuario"})`,
                );
              },
            })
          }
        />
        <SettingsMenuRow
          icon={<FileText size={17} color="#0ea5e9" />}
          iconBg="rgba(14, 165, 233, 0.14)"
          title="Termos de Uso"
          onPress={() =>
            setInfoModal({
              title: "Termos de Uso",
              body: "Ao utilizar o Musicpostr, você concorda em respeitar direitos autorais, publicar avaliações genuínas sobre álbuns e artistas, manter a segurança de suas credenciais e seguir nossas diretrizes comunitárias.",
            })
          }
        />
        <SettingsMenuRow
          icon={<ShieldCheck size={17} color="#06b6d4" />}
          iconBg="rgba(6, 182, 212, 0.14)"
          title="Política de Privacidade"
          onPress={() =>
            setInfoModal({
              title: "Política de Privacidade",
              body: "Seus dados são protegidos com autenticação segura, criptografia em trânsito e controles granulares de visibilidade. Conforme a LGPD, você pode exportar uma cópia completa dos seus dados ou excluir sua conta a qualquer momento.",
            })
          }
        />
        <SettingsMenuRow
          icon={<Info size={17} color="#a855f7" />}
          iconBg="rgba(168, 85, 247, 0.14)"
          title="Diretrizes da Comunidade"
          showDivider={false}
          onPress={() =>
            setInfoModal({
              title: "Diretrizes da Comunidade",
              body: "Valorize críticas construtivas e a paixão pela música. Assédio, discurso de ódio, spam, contas falsas e spoilers sem aviso não são permitidos e podem resultar em suspensão.",
            })
          }
        />
      </SettingsSectionCard>

      <SettingsSectionCard
        title={t("settings.data.about")}
        icon={<Info size={16} color={colors.primary} />}
      >
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, { color: colors.mutedForeground }]}>
            {tr("Versão")}
          </Text>
          <Text style={[styles.infoVal, { color: colors.foreground }]}>
            {appVersion} (Mobile)
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, { color: colors.mutedForeground }]}>
            {tr("Plataforma")}
          </Text>
          <Text style={[styles.infoVal, { color: colors.foreground }]}>
            {osLabel}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, { color: colors.mutedForeground }]}>
            {tr("Dispositivo")}
          </Text>
          <Text style={[styles.infoVal, { color: colors.foreground }]}>
            {tr(deviceLabel)}
          </Text>
        </View>
        <View style={styles.infoRow}>
          <Text style={[styles.infoKey, { color: colors.mutedForeground }]}>
            {tr("Uso Hoje")}
          </Text>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Clock size={12} color={colors.mutedForeground} />
            <Text style={[styles.infoVal, { color: colors.foreground }]}>
              {dailyUsageMinutes} min
            </Text>
          </View>
        </View>
        <Text
          style={{
            fontSize: 11.5,
            color: colors.mutedForeground,
            lineHeight: 17,
            marginTop: 4,
          }}
        >
          {tr(
            "O Musicpostr é uma rede social interativa para catalogar, avaliar e descobrir álbuns musicais com a comunidade.",
          )}
        </Text>
      </SettingsSectionCard>

      <SettingsSectionCard
        title={t("settings.data.danger")}
        icon={<AlertTriangle size={16} color={colors.destructive} />}
        subtitle="Ações sensíveis que afetam o acesso à sua conta."
      >
        <SettingsMenuRow
          icon={<EyeOff size={16} color={colors.amber} />}
          iconBg={`${colors.amber}18`}
          title="Desativar Conta Temporariamente"
          subtitle="Oculta seu perfil até o próximo login"
          onPress={() => handleDangerAction("deactivate")}
        />
        <SettingsMenuRow
          icon={<Trash2 size={16} color={colors.destructive} />}
          title="Excluir Conta Permanentemente"
          subtitle="Remove definitivamente seu perfil, reviews e listas"
          destructive
          showDivider={false}
          onPress={() => handleDangerAction("delete")}
        />
      </SettingsSectionCard>
    </>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <Animated.View
        style={{
          flex: 1,
          opacity: sectionOpacity,
          transform: [{ translateX: sectionTranslateX }],
        }}
      >
        <ScrollView
          ref={scrollRef}
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.container,
            {
              paddingTop: Math.max(insets.top, 16),
              paddingBottom: keyboardHeight > 0 ? 24 : 44,
            },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {activeSection === "hub" && renderHub()}
          {activeSection === "profile" && renderProfileSection()}
          {activeSection === "account" && renderAccountSection()}
          {activeSection === "security" && renderSecuritySection()}
          {activeSection === "privacy" && renderPrivacySection()}
          {activeSection === "moderation" && renderModerationSection()}
          {activeSection === "notifications" && renderNotificationsSection()}
          {activeSection === "appearance" && renderAppearanceSection()}
          {activeSection === "data_about" && renderDataAboutSection()}
        </ScrollView>
      </Animated.View>

      {/* Modal de Configuração de Autenticação em Dois Fatores (2FA) */}
      <SmoothModal
        visible={isTwoFactorModalOpen}
        onClose={() => setIsTwoFactorModalOpen(false)}
        variant="dialog"
        avoidKeyboard
      >
        <View
          style={[
            styles.modalCard,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.modalHeader}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 8,
                flex: 1,
              }}
            >
              <ShieldCheck size={20} color={colors.primary} />
              <Text style={[styles.modalTitle, { color: colors.foreground }]}>
                {tr("Configurar 2FA")}
              </Text>
            </View>
            <TouchableOpacity onPress={() => setIsTwoFactorModalOpen(false)}>
              <X size={18} color={colors.mutedForeground} />
            </TouchableOpacity>
          </View>

          {twoFactorSetupData?.method === "totp" ? (
            <View style={{ gap: 10 }}>
              <Text
                style={{
                  fontSize: 12.5,
                  color: colors.mutedForeground,
                  lineHeight: 18,
                }}
              >
                {tr(
                  "Adicione a chave secreta abaixo ao seu aplicativo autenticador (Google Authenticator, Authy ou 1Password) e digite o código de 6 dígitos gerado:",
                )}
              </Text>
              <View
                style={[
                  styles.secretBox,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  selectable
                  style={{
                    flex: 1,
                    fontSize: 13,
                    fontWeight: "800",
                    color: colors.foreground,
                    letterSpacing: 1.2,
                  }}
                >
                  {twoFactorSetupData.secret}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    if (twoFactorSetupData.secret) {
                      void Share.share({ message: twoFactorSetupData.secret });
                    }
                  }}
                  style={{ padding: 4 }}
                >
                  <Copy size={15} color={colors.primary} />
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <Text
              style={{
                fontSize: 12.5,
                color: colors.mutedForeground,
                lineHeight: 18,
              }}
            >
              {tr(
                `Enviamos um código de verificação de 6 dígitos para o seu e-mail cadastrado (${twoFactorSetupData?.email}). Digite-o abaixo para ativar a autenticação em dois fatores:`,
              )}
            </Text>
          )}

          <TextInput
            value={twoFactorCode}
            onChangeText={setTwoFactorCode}
            placeholder="000000"
            placeholderTextColor={colors.mutedForeground}
            keyboardType="number-pad"
            maxLength={6}
            style={[
              styles.otpInput,
              {
                backgroundColor: colors.background,
                borderColor: colors.border,
                color: colors.foreground,
              },
            ]}
          />

          {twoFactorError ? (
            <Text
              style={{
                fontSize: 12,
                color: colors.destructive,
                fontWeight: "700",
              }}
            >
              {tr(twoFactorError)}
            </Text>
          ) : null}

          <TouchableOpacity
            onPress={() => void handleConfirmTwoFactorCode()}
            disabled={twoFactorLoading}
            activeOpacity={0.85}
            style={[styles.saveBtn, { backgroundColor: colors.primary }]}
          >
            {twoFactorLoading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <ShieldCheck size={16} color="#fff" />
            )}
            <Text style={{ color: "#fff", fontSize: 13, fontWeight: "800" }}>
              {tr("Confirmar e Ativar 2FA")}
            </Text>
          </TouchableOpacity>
        </View>
      </SmoothModal>

      {/* Modal de Informações Legais / Suporte */}
      <SmoothModal
        visible={Boolean(infoModal)}
        onClose={() => setInfoModal(null)}
        variant="dialog"
      >
        {infoModal ? (
          <View
            style={[
              styles.modalCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <Text
                style={[
                  styles.modalTitle,
                  { color: colors.foreground, flex: 1 },
                ]}
              >
                {tr(infoModal.title)}
              </Text>
              <TouchableOpacity onPress={() => setInfoModal(null)}>
                <X size={18} color={colors.mutedForeground} />
              </TouchableOpacity>
            </View>
            <Text
              style={{
                fontSize: 13,
                color: colors.mutedForeground,
                lineHeight: 20,
              }}
            >
              {tr(infoModal.body)}
            </Text>
            <View
              style={{
                flexDirection: "row",
                gap: 10,
                justifyContent: "flex-end",
                marginTop: 6,
              }}
            >
              {infoModal.actionLabel && infoModal.onAction ? (
                <TouchableOpacity
                  onPress={() => {
                    infoModal.onAction?.();
                    setInfoModal(null);
                  }}
                  style={[
                    styles.outlineBtn,
                    {
                      backgroundColor: colors.primary,
                      borderColor: colors.primary,
                      height: 38,
                    },
                  ]}
                >
                  <Text
                    style={{ color: "#fff", fontSize: 12.5, fontWeight: "800" }}
                  >
                    {tr(infoModal.actionLabel)}
                  </Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={() => setInfoModal(null)}
                style={[
                  styles.outlineBtn,
                  {
                    backgroundColor: colors.secondary,
                    borderColor: colors.border,
                    height: 38,
                  },
                ]}
              >
                <Text
                  style={{
                    color: colors.foreground,
                    fontSize: 12.5,
                    fontWeight: "700",
                  }}
                >
                  {t("common.close")}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}
      </SmoothModal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 14,
    paddingBottom: 44,
    gap: 16,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 42,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  profileSummaryCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  summaryAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  miniPill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  groupLabel: {
    fontSize: 11,
    fontWeight: "800",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    paddingHorizontal: 4,
  },
  menuCard: {
    borderRadius: 20,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  feedbackBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  linkedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  outlineBtn: {
    paddingHorizontal: 14,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  infoKey: {
    fontSize: 12,
    fontWeight: "600",
  },
  infoVal: {
    fontSize: 12,
    fontWeight: "700",
  },
  deviceCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  addTagRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  addTagInput: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13,
  },
  addTagBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  tagWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  tagChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  themeRow: {
    flexDirection: "row",
    gap: 10,
  },
  themeOption: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
  },
  saveBtn: {
    height: 46,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  footerNote: {
    fontSize: 11,
    textAlign: "center",
    marginTop: 4,
  },
  modalCard: {
    width: "92%",
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: "900",
  },
  secretBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
  otpInput: {
    height: 48,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 20,
    fontWeight: "800",
    letterSpacing: 6,
    textAlign: "center",
  },
});
