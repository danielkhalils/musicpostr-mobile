import React, { useRef, useState } from 'react';
import {
  Animated,
  Easing,
  View,
  Text,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react-native';
import { useAppTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { useKeyboardHeight } from '@/hooks/use-keyboard-height';
import { SocialIcon } from '@/components/SocialIcon';
import { SmoothModal } from '@/components/SmoothModal';
import {
  signIn,
  signInWithOAuthProvider,
  signUp,
} from '@/services/auth.service';
import {
  checkLoginRequiresTwoFactor,
  recordLoginActivityAndNotify,
  verifyLoginTwoFactorCode,
  type TwoFactorMethod,
} from '@/services/security.service';
import { loadExtendedSettings } from '@/services/settings.service';
import { supabase } from '@/services/supabase';
import { triggerTimelineIntroOnSignup } from '@/services/musicBrainz.service';

interface AuthScreenContentProps {
  initialMode?: 'login' | 'register';
  onSuccessRedirect?: string;
}

export function AuthScreenContent({
  initialMode = 'login',
  onSuccessRedirect,
}: AuthScreenContentProps) {
  const { colors, isDark } = useAppTheme();
  const { t, tr } = useSettings();
  const insets = useSafeAreaInsets();
  const keyboardHeight = useKeyboardHeight();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const sectionOffsets = useRef({ card: 0, animated: 0, form: 0 });
  const fieldYMap = useRef<Record<string, number>>({});

  const scrollToField = (fieldKey: string) => {
    const fieldY = fieldYMap.current[fieldKey];
    setTimeout(() => {
      if (typeof fieldY === 'number') {
        const absoluteY =
          sectionOffsets.current.card +
          sectionOffsets.current.animated +
          sectionOffsets.current.form +
          fieldY;
        scrollRef.current?.scrollTo({
          y: Math.max(0, absoluteY - 120),
          animated: true,
        });
      } else {
        scrollRef.current?.scrollToEnd({ animated: true });
      }
    }, 150);
  };

  const registerFieldLayout = (fieldKey: string, y: number) => {
    fieldYMap.current[fieldKey] = y;
  };

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const isLogin = mode === 'login';

  // Animação suave na transição entre Entrar e Cadastrar
  const [formAnim] = useState(() => new Animated.Value(1));
  const [formTranslateY] = useState(() => new Animated.Value(0));

  const switchMode = (nextMode: 'login' | 'register') => {
    if (nextMode === mode) return;
    setErrorMessage(null);
    setSuccessBanner(null);

    Animated.parallel([
      Animated.timing(formAnim, {
        toValue: 0,
        duration: 130,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(formTranslateY, {
        toValue: nextMode === 'register' ? 10 : -10,
        duration: 130,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setMode(nextMode);
      formTranslateY.setValue(nextMode === 'register' ? -10 : 10);
      Animated.parallel([
        Animated.timing(formAnim, {
          toValue: 1,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(formTranslateY, {
          toValue: 0,
          duration: 220,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
    });
  };

  // Form Fields
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(true);

  // UI state
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [socialLoading, setSocialLoading] = useState<'google' | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [twoFactorChallenge, setTwoFactorChallenge] = useState<{
    method: TwoFactorMethod;
    factorId?: string;
    email?: string;
  } | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState('');
  const [twoFactorVerifying, setTwoFactorVerifying] = useState(false);
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);

  // Field validation
  const validateForm = (): boolean => {
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!trimmedEmail) {
      setErrorMessage('Por favor, informe seu endereço de e-mail.');
      return false;
    }

    if (!emailRegex.test(trimmedEmail)) {
      setErrorMessage('Por favor, insira um endereço de e-mail válido.');
      return false;
    }

    if (!password) {
      setErrorMessage('Por favor, insira sua senha.');
      return false;
    }

    if (password.length < 6) {
      setErrorMessage('A senha deve conter no mínimo 6 caracteres.');
      return false;
    }

    if (!isLogin) {
      if (!name.trim()) {
        setErrorMessage('Por favor, informe seu nome completo.');
        return false;
      }

      const cleanUsername = username.trim().replace(/^@/, '');
      if (!cleanUsername || cleanUsername.length < 3) {
        setErrorMessage('O username deve ter no mínimo 3 caracteres alfanuméricos.');
        return false;
      }

      if (password !== confirmPassword) {
        setErrorMessage('As senhas digitadas não coincidem. Verifique e tente novamente.');
        return false;
      }

      if (!agreeTerms) {
        setErrorMessage('Você precisa aceitar os Termos de Uso e a Política de Privacidade.');
        return false;
      }
    }

    return true;
  };

  const completeLoginFlow = async (loginEmail: string) => {
    try {
      const {
        data: { user: authedUser },
      } = await supabase.auth.getUser();
      if (authedUser?.id) {
        const extSettings = await loadExtendedSettings(authedUser.id);
        await recordLoginActivityAndNotify({
          userId: authedUser.id,
          email: authedUser.email || loginEmail,
          loginAlertsEnabled: extSettings.loginAlerts,
          suspiciousApprovalEnabled: extSettings.suspiciousLoginApproval,
        });
      }
    } catch {
      // non-blocking
    }
    setSuccessBanner('Login realizado com sucesso! Bem-vindo(a) de volta.');
    const target = onSuccessRedirect || '/(tabs)';
    router.replace(target as any);
  };

  const handleVerifyTwoFactorLogin = async () => {
    if (!twoFactorChallenge) return;
    setTwoFactorError(null);
    setTwoFactorVerifying(true);
    const res = await verifyLoginTwoFactorCode({
      method: twoFactorChallenge.method,
      factorId: twoFactorChallenge.factorId,
      email: twoFactorChallenge.email,
      code: twoFactorCode,
    });
    setTwoFactorVerifying(false);

    if (!res.ok) {
      setTwoFactorError(res.error || 'Código 2FA inválido.');
      return;
    }

    const verifiedEmail = twoFactorChallenge.email || email.trim();
    setTwoFactorChallenge(null);
    setTwoFactorCode('');
    await completeLoginFlow(verifiedEmail);
  };

  const handleLoginSubmit = async (loginEmail: string, loginPassword: string) => {
    try {
      await signIn({
        email: loginEmail,
        password: loginPassword,
      });

      const mfaCheck = await checkLoginRequiresTwoFactor();
      if (mfaCheck.required && mfaCheck.method) {
        setTwoFactorCode('');
        setTwoFactorError(null);
        setTwoFactorChallenge({
          method: mfaCheck.method,
          factorId: mfaCheck.factorId,
          email: mfaCheck.email || loginEmail,
        });
        return;
      }

      await completeLoginFlow(loginEmail);
    } catch (error: any) {
      const msg = error?.message || 'Não foi possível realizar o login.';
      setErrorMessage('Erro ao entrar: ' + msg);
      if (typeof alert === 'function') {
        alert('Erro ao entrar: ' + msg);
      } else {
        Alert.alert('Erro ao entrar', msg);
      }
    }
  };

  const handleSignUpSubmit = async (
    registerEmail: string,
    registerPassword: string,
    registerUsername: string,
    registerFullName: string
  ) => {
    try {
      const authData = await signUp({
        email: registerEmail,
        password: registerPassword,
        username: registerUsername,
        fullName: registerFullName,
      });

      triggerTimelineIntroOnSignup();

      if (authData.session) {
        setSuccessBanner('Conta criada com sucesso! Seja bem-vindo(a) ao Musicpostr.');
        const target = onSuccessRedirect || '/(tabs)';
        router.replace(target as any);
      } else {
        setSuccessBanner(
          'Conta criada! Confirme seu e-mail para entrar no Musicpostr.'
        );
        setMode('login');
      }
    } catch (error: any) {
      const msg = error?.message || 'Não foi possível criar a sua conta.';
      setErrorMessage('Erro ao cadastrar: ' + msg);
      if (typeof alert === 'function') {
        alert('Erro ao cadastrar: ' + msg);
      } else {
        Alert.alert('Erro ao cadastrar', msg);
      }
    }
  };

  const handleEmailAuth = async () => {
    if (!validateForm()) return;

    setIsLoading(true);
    setErrorMessage(null);

    const trimmedEmail = email.trim().toLowerCase();

    try {
      if (isLogin) {
        await handleLoginSubmit(trimmedEmail, password);
      } else {
        const cleanUsername =
          username.trim().replace(/^@/, '') || trimmedEmail.split('@')[0];
        const cleanName = name.trim();
        await handleSignUpSubmit(trimmedEmail, password, cleanUsername, cleanName);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleSocialAuth = async () => {
    setErrorMessage(null);
    setSuccessBanner(null);
    setSocialLoading('google');

    try {
      const result = await signInWithOAuthProvider('google');
      if (result.canceled) {
        return;
      }
      if (!result.success) {
        setErrorMessage(
          result.error || 'Não foi possível autenticar com o Google.'
        );
        return;
      }

      if (Platform.OS !== 'web') {
        setSuccessBanner('Conectado com Google com sucesso!');
        const target = onSuccessRedirect || '/(tabs)';
        router.replace(target as any);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Erro ao autenticar com o Google.');
    } finally {
      setSocialLoading(null);
    }
  };

  const handleForgotPassword = () => {
    router.push({
      pathname: '/forgot-password' as any,
      params: email.trim() ? { email: email.trim() } : {},
    });
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1, backgroundColor: colors.background }}
        contentContainerStyle={[
          styles.scrollContainer,
          {
            paddingTop: Math.max(insets.top + 12, 24),
            paddingBottom:
              keyboardHeight > 0 ? 20 : Math.max(insets.bottom + 20, 28),
            justifyContent: keyboardHeight > 0 ? 'flex-start' : 'center',
          },
        ]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        showsVerticalScrollIndicator={false}
      >
        <View
          onLayout={(e) => {
            sectionOffsets.current.card = e.nativeEvent.layout.y;
          }}
          style={[
            styles.authCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          {/* Cabeçalho da Marca */}
          <View style={styles.headerCenter}>
            <View
              style={[
                styles.logoWrap,
                { backgroundColor: `${colors.primary}18` },
              ]}
            >
              <Image
                source={require('@/assets/icon_transparent_128x128.png')}
                style={styles.logoImg}
                contentFit="contain"
              />
            </View>

            <Text style={[styles.brandTitle, { color: colors.foreground }]}>
              MUSICPOSTR
            </Text>

            <Text
              style={[styles.brandSubtitle, { color: colors.mutedForeground }]}
            >
              {isLogin
                ? tr('Conecte-se para avaliar álbuns, seguir seus ídolos e interagir com a comunidade.')
                : tr('Crie sua conta gratuita e comece sua jornada de descobertas e resenhas musicais.')}
            </Text>
          </View>

          {/* Abas Alternadoras Entrar / Cadastrar */}
          <View
            style={[
              styles.tabsContainer,
              { backgroundColor: colors.secondary, borderColor: colors.border },
            ]}
          >
            <TouchableOpacity
              onPress={() => switchMode('login')}
              style={[
                styles.tabBtn,
                isLogin && {
                  backgroundColor: colors.primary,
                  shadowColor: colors.primary,
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.35,
                  shadowRadius: 6,
                  elevation: 3,
                },
              ]}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.tabBtnText,
                  { color: isLogin ? '#ffffff' : colors.mutedForeground },
                ]}
              >
                {tr('Entrar')}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => switchMode('register')}
              style={[
                styles.tabBtn,
                !isLogin && {
                  backgroundColor: colors.primary,
                  shadowColor: colors.primary,
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: 0.35,
                  shadowRadius: 6,
                  elevation: 3,
                },
              ]}
              activeOpacity={0.8}
            >
              <Text
                style={[
                  styles.tabBtnText,
                  { color: !isLogin ? '#ffffff' : colors.mutedForeground },
                ]}
              >
                {tr('Cadastrar')}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Banner de Sucesso */}
          {successBanner && (
            <View
              style={[
                styles.alertBox,
                {
                  backgroundColor: `${colors.emerald}18`,
                  borderColor: `${colors.emerald}50`,
                },
              ]}
            >
              <Check size={18} color={colors.emerald} />
              <Text
                style={[
                  styles.alertText,
                  { color: colors.emerald, flex: 1 },
                ]}
              >
                {tr(successBanner)}
              </Text>
            </View>
          )}

          {/* Banner de Erro */}
          {errorMessage && (
            <View
              style={[
                styles.alertBox,
                {
                  backgroundColor: `${colors.destructive}18`,
                  borderColor: `${colors.destructive}50`,
                },
              ]}
            >
              <AlertCircle size={18} color={colors.destructive} />
              <Text
                style={[
                  styles.alertText,
                  { color: colors.destructive, flex: 1 },
                ]}
              >
                {tr(errorMessage)}
              </Text>
            </View>
          )}

          {/* Conteúdo animado na transição entre Entrar e Cadastrar */}
          <Animated.View
            onLayout={(e) => {
              sectionOffsets.current.animated = e.nativeEvent.layout.y;
            }}
            style={{
              gap: 16,
              opacity: formAnim,
              transform: [{ translateY: formTranslateY }],
            }}
          >
          {/* Seção de Cadastro / Login Social (Google) */}
          <View style={styles.socialSection}>
            {/* Botão Google */}
            <TouchableOpacity
              onPress={handleSocialAuth}
              disabled={isLoading || socialLoading !== null}
              style={[
                styles.socialBtn,
                {
                  backgroundColor: isDark ? '#18181b' : '#ffffff',
                  borderColor: colors.border,
                },
              ]}
              activeOpacity={0.85}
            >
              {socialLoading === 'google' ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <SocialIcon name="google" size={19} />
                  <Text
                    style={[
                      styles.socialBtnText,
                      { color: colors.foreground },
                    ]}
                  >
                    {isLogin
                      ? tr('Continuar com o Google')
                      : tr('Cadastrar com o Google')}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          </View>

          {/* Divisor Visual */}
          <View style={styles.dividerRow}>
            <View
              style={[styles.dividerLine, { backgroundColor: colors.border }]}
            />
            <Text
              style={[
                styles.dividerText,
                { color: colors.mutedForeground },
              ]}
            >
              {tr('ou com seu e-mail')}
            </Text>
            <View
              style={[styles.dividerLine, { backgroundColor: colors.border }]}
            />
          </View>

          {/* Formulário de E-mail e Senha */}
          <View
            style={styles.formContainer}
            onLayout={(e) => {
              sectionOffsets.current.form = e.nativeEvent.layout.y;
            }}
          >
            {/* Campos exclusivos de Cadastro */}
            {!isLogin && (
              <>
                {/* Nome Completo */}
                <View
                  style={styles.fieldGroup}
                  onLayout={(e) => registerFieldLayout('name', e.nativeEvent.layout.y)}
                >
                  <Text style={[styles.label, { color: colors.foreground }]}>
                    {tr('Nome Completo')}
                  </Text>
                  <View
                    style={[
                      styles.inputWrapper,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <User size={18} color={colors.mutedForeground} />
                    <TextInput
                      placeholder={tr('Ex: Ana Beatriz')}
                      placeholderTextColor={colors.mutedForeground}
                      value={name}
                      onChangeText={setName}
                      onFocus={() => scrollToField('name')}
                      autoCapitalize="words"
                      style={[styles.input, { color: colors.foreground }]}
                    />
                  </View>
                </View>

                {/* Nome de Usuário (@) */}
                <View
                  style={styles.fieldGroup}
                  onLayout={(e) => registerFieldLayout('username', e.nativeEvent.layout.y)}
                >
                  <Text style={[styles.label, { color: colors.foreground }]}>
                    {tr('Nome de Usuário (@)')}
                  </Text>
                  <View
                    style={[
                      styles.inputWrapper,
                      {
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.atSignPrefix,
                        { color: colors.primary },
                      ]}
                    >
                      @
                    </Text>
                    <TextInput
                      placeholder="anabeat"
                      placeholderTextColor={colors.mutedForeground}
                      value={username}
                      onChangeText={setUsername}
                      onFocus={() => scrollToField('username')}
                      autoCapitalize="none"
                      autoCorrect={false}
                      style={[styles.input, { color: colors.foreground }]}
                    />
                  </View>
                </View>
              </>
            )}

            {/* E-mail */}
            <View
              style={styles.fieldGroup}
              onLayout={(e) => registerFieldLayout('email', e.nativeEvent.layout.y)}
            >
              <Text style={[styles.label, { color: colors.foreground }]}>
                {tr('Endereço de E-mail')}
              </Text>
              <View
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Mail size={18} color={colors.mutedForeground} />
                <TextInput
                  placeholder="seu@email.com"
                  placeholderTextColor={colors.mutedForeground}
                  value={email}
                  onChangeText={setEmail}
                  onFocus={() => scrollToField('email')}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  style={[styles.input, { color: colors.foreground }]}
                />
              </View>
            </View>

            {/* Senha */}
            <View
              style={styles.fieldGroup}
              onLayout={(e) => registerFieldLayout('password', e.nativeEvent.layout.y)}
            >
              <View style={styles.labelRow}>
                <Text style={[styles.label, { color: colors.foreground }]}>
                  {tr('Senha')}
                </Text>
                {isLogin && (
                  <TouchableOpacity
                    onPress={handleForgotPassword}
                    activeOpacity={0.7}
                  >
                    <Text
                      style={[
                        styles.forgotPasswordText,
                        { color: colors.primary },
                      ]}
                    >
                      {tr('Esqueceu a senha?')}
                    </Text>
                  </TouchableOpacity>
                )}
              </View>

              <View
                style={[
                  styles.inputWrapper,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Lock size={18} color={colors.mutedForeground} />
                <TextInput
                  secureTextEntry={!showPassword}
                  placeholder={
                    isLogin ? '••••••••' : tr('Mínimo de 6 caracteres')
                  }
                  placeholderTextColor={colors.mutedForeground}
                  value={password}
                  onChangeText={setPassword}
                  onFocus={() => scrollToField('password')}
                  autoCapitalize="none"
                  style={[styles.input, { color: colors.foreground }]}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword(!showPassword)}
                  style={styles.eyeBtn}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  {showPassword ? (
                    <EyeOff size={18} color={colors.mutedForeground} />
                  ) : (
                    <Eye size={18} color={colors.mutedForeground} />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* Confirmar Senha (Apenas Cadastro) */}
            {!isLogin && (
              <View
                style={styles.fieldGroup}
                onLayout={(e) => registerFieldLayout('confirmPassword', e.nativeEvent.layout.y)}
              >
                <Text style={[styles.label, { color: colors.foreground }]}>
                  {t('auth.confirmPassword')}
                </Text>
                <View
                  style={[
                    styles.inputWrapper,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Lock size={18} color={colors.mutedForeground} />
                  <TextInput
                    secureTextEntry={!showConfirmPassword}
                    placeholder={tr('Repita a mesma senha')}
                    placeholderTextColor={colors.mutedForeground}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    onFocus={() => scrollToField('confirmPassword')}
                    autoCapitalize="none"
                    style={[styles.input, { color: colors.foreground }]}
                  />
                  <TouchableOpacity
                    onPress={() =>
                      setShowConfirmPassword(!showConfirmPassword)
                    }
                    style={styles.eyeBtn}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={18} color={colors.mutedForeground} />
                    ) : (
                      <Eye size={18} color={colors.mutedForeground} />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Checkbox Termos de Uso (Apenas Cadastro) */}
            {!isLogin && (
              <TouchableOpacity
                onPress={() => setAgreeTerms(!agreeTerms)}
                style={styles.termsRow}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.checkbox,
                    {
                      borderColor: agreeTerms
                        ? colors.primary
                        : colors.mutedForeground,
                      backgroundColor: agreeTerms
                        ? colors.primary
                        : 'transparent',
                    },
                  ]}
                >
                  {agreeTerms && <Check size={13} color="#ffffff" />}
                </View>
                <Text
                  style={[
                    styles.termsText,
                    { color: colors.mutedForeground },
                  ]}
                >
                  {tr('Concordo com os')}{' '}
                  <Text style={{ color: colors.primary, fontWeight: '700' }}>
                    {tr('Termos de Serviço')}
                  </Text>{' '}
                  &amp;{' '}
                  <Text style={{ color: colors.primary, fontWeight: '700' }}>
                    {tr('Política de Privacidade')}
                  </Text>
                  .
                </Text>
              </TouchableOpacity>
            )}

            {/* Botão Principal de Submissão */}
            <TouchableOpacity
              onPress={handleEmailAuth}
              disabled={isLoading || socialLoading !== null}
              style={[
                styles.submitBtn,
                { backgroundColor: colors.primary },
              ]}
              activeOpacity={0.85}
            >
              {isLoading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <Text style={styles.submitBtnText}>
                    {isLogin
                      ? tr('Entrar no Musicpostr')
                      : tr('Criar Minha Conta Gratuita')}
                  </Text>
                  <ArrowRight size={17} color="#ffffff" />
                </>
              )}
            </TouchableOpacity>
          </View>
          </Animated.View>

          {/* Rodapé Alternador entre Login e Cadastro */}
          <View
            style={[
              styles.footerRow,
              { borderTopColor: colors.border },
            ]}
          >
            <Text
              style={[
                styles.footerText,
                { color: colors.mutedForeground },
              ]}
            >
              {isLogin ? t('auth.noAccount') : t('auth.hasAccount')}
            </Text>
            <TouchableOpacity
              onPress={() => switchMode(isLogin ? 'register' : 'login')}
              activeOpacity={0.7}
            >
              <Text
                style={[
                  styles.footerLinkText,
                  { color: colors.primary },
                ]}
              >
                {isLogin ? t('auth.signUpLink') : t('auth.signInLink')}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Modal de Verificação em Dois Fatores (2FA) no Login */}
      <SmoothModal
        visible={Boolean(twoFactorChallenge)}
        variant="dialog"
        avoidKeyboard
        onClose={() => {
          setTwoFactorChallenge(null);
          void supabase.auth.signOut({ scope: 'local' });
        }}
      >
        <View
          style={{
            width: '92%',
            maxWidth: 400,
            borderRadius: 22,
            borderWidth: 1,
            padding: 18,
            gap: 14,
            backgroundColor: colors.card,
            borderColor: colors.border,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <ShieldCheck size={20} color={colors.primary} />
            <Text style={{ fontSize: 16, fontWeight: '900', color: colors.foreground }}>
              {t('auth.twoFactorTitle')}
            </Text>
          </View>
          <Text style={{ fontSize: 12.5, color: colors.mutedForeground, lineHeight: 18 }}>
            {twoFactorChallenge?.method === 'totp'
              ? tr('Digite o código de 6 dígitos gerado pelo seu aplicativo autenticador:')
              : tr(`Enviamos um código de 6 dígitos para ${twoFactorChallenge?.email}. Digite-o abaixo para continuar:`)}
          </Text>
          <TextInput
            value={twoFactorCode}
            onChangeText={setTwoFactorCode}
            placeholder="000000"
            placeholderTextColor={colors.mutedForeground}
            keyboardType="number-pad"
            maxLength={6}
            style={{
              height: 48,
              borderRadius: 14,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.background,
              color: colors.foreground,
              fontSize: 20,
              fontWeight: '800',
              letterSpacing: 6,
              textAlign: 'center',
            }}
          />
          {twoFactorError ? (
            <Text style={{ fontSize: 12, color: colors.destructive, fontWeight: '700' }}>
              {tr(twoFactorError)}
            </Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity
              onPress={() => {
                setTwoFactorChallenge(null);
                void supabase.auth.signOut({ scope: 'local' });
              }}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.secondary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ color: colors.foreground, fontSize: 13, fontWeight: '700' }}>
                {t('common.cancel')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void handleVerifyTwoFactorLogin()}
              disabled={twoFactorVerifying}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 999,
                backgroundColor: colors.primary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {twoFactorVerifying ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>
                  {t('auth.verifyBtn')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </SmoothModal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 16,
    paddingVertical: 32,
  },
  authCard: {
    borderRadius: 28,
    borderWidth: 1,
    padding: 22,
    gap: 18,
    position: 'relative',
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 18,
    elevation: 8,
  },
  closeBtn: {
    position: 'absolute',
    top: 18,
    right: 18,
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  headerCenter: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  logoWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  logoImg: {
    width: 48,
    height: 48,
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 2,
  },
  brandSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  tabsContainer: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  alertText: {
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
  socialSection: {
    gap: 10,
  },
  socialBtn: {
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 2,
  },
  appleBtn: {
    borderWidth: 0,
  },
  socialBtnText: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 1,
  },
  dividerText: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  formContainer: {
    gap: 14,
  },
  fieldGroup: {
    gap: 6,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  forgotPasswordText: {
    fontSize: 12,
    fontWeight: '700',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 10,
  },
  atSignPrefix: {
    fontSize: 15,
    fontWeight: '800',
  },
  input: {
    flex: 1,
    height: '100%',
    fontSize: 13,
    fontWeight: '500',
  },
  eyeBtn: {
    padding: 4,
  },
  termsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 2,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  termsText: {
    fontSize: 11,
    lineHeight: 16,
    flex: 1,
  },
  submitBtn: {
    height: 48,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 6,
    shadowColor: '#8b5cf6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
    elevation: 4,
  },
  submitBtnText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    paddingTop: 14,
    gap: 4,
  },
  footerText: {
    fontSize: 12,
  },
  footerLinkText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
