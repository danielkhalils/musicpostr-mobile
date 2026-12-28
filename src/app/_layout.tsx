import { AuthProvider, useAuth } from '@/context/AuthContext';
import { HeaderVisibilityProvider } from '@/context/HeaderVisibilityContext';
import { SettingsProvider, useSettings } from '@/context/SettingsContext';
import { AppThemeProvider, useAppTheme } from '@/context/ThemeContext';
import { ToastProvider } from '@/context/ToastContext';
import { ConfirmModalProvider } from '@/context/ConfirmModalContext';
import { AppSplashScreen } from '@/components/AppSplashOverlay';
import { AuthTransitionOverlay } from '@/components/AuthTransitionOverlay';
import { useNowPlayingAutoSync } from '@/hooks/use-now-playing-auto-sync';
import {
  isGooglePlayBillingSupported,
  restoreMusicproSubscription,
} from '@/services/billing.service';
import { router, Stack, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { LogBox, View } from 'react-native';

LogBox.ignoreLogs([
  "ImageBackground is deprecated and will be removed in a future release.",
]);

export const unstable_settings = {
  anchor: "(tabs)",
};

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { colors, isDark } = useAppTheme();
  const { isLoading, session, user, refreshProfile } = useAuth();
  const { settings, updateSetting } = useSettings();
  const segments = useSegments();
  const isAuthenticated = Boolean(session && user);

  useNowPlayingAutoSync();

  // Sincroniza silenciosamente a assinatura mensal da Google Play Store ao iniciar em build nativo Android
  useEffect(() => {
    if (!isAuthenticated || !user?.id || !isGooglePlayBillingSupported()) return;
    let alive = true;
    restoreMusicproSubscription(user.id)
      .then(async (res) => {
        if (!alive || !res.supported || res.error) return;
        if (Boolean(settings.isPro) !== res.active) {
          await updateSetting('isPro', res.active);
          await refreshProfile();
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [isAuthenticated, user?.id]);

  useEffect(() => {
    if (isLoading) return;
    const topSegment = segments[0];
    const isPublicAuthRoute =
      topSegment === "login" ||
      topSegment === "register" ||
      topSegment === "forgot-password" ||
      topSegment === "auth";

    if (!isAuthenticated && !isPublicAuthRoute) {
      router.replace("/login" as any);
    } else if (
      isAuthenticated &&
      (topSegment === "login" ||
        topSegment === "register" ||
        topSegment === "forgot-password" ||
        topSegment === "auth")
    ) {
      router.replace("/(tabs)" as any);
    }
  }, [isLoading, isAuthenticated, segments]);

  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [isLoading]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(colors.background).catch(() => {});
  }, [colors.background]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={isDark ? "light" : "dark"} />
      {!isLoading && (
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            animation: settings.reduceMotion ? "none" : "slide_from_right",
            gestureEnabled: true,
          }}
        >
          <Stack.Protected guard={isAuthenticated} redirectTo="login">
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="notifications"
              options={{ headerShown: false }}
            />
            <Stack.Screen name="album/[id]" options={{ headerShown: false }} />
            <Stack.Screen
              name="album-reviews/[id]"
              options={{ headerShown: false }}
            />
            <Stack.Screen name="communities" options={{ headerShown: false }} />
            <Stack.Screen
              name="community/[albumId]"
              options={{ headerShown: false }}
            />
            <Stack.Screen name="artist/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="label/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="list/[id]" options={{ headerShown: false }} />
            <Stack.Screen name="top-albuns" options={{ headerShown: false }} />
            <Stack.Screen name="my-reviews" options={{ headerShown: false }} />
            <Stack.Screen name="favorites" options={{ headerShown: false }} />
            <Stack.Screen name="friends" options={{ headerShown: false }} />
            <Stack.Screen name="idols" options={{ headerShown: false }} />
            <Stack.Screen name="lists" options={{ headerShown: false }} />
            <Stack.Screen name="settings" options={{ headerShown: false }} />
            <Stack.Screen name="musicpro" options={{ headerShown: false }} />
            <Stack.Screen name="post/[id]" options={{ headerShown: false }} />
            <Stack.Screen
              name="user/[username]"
              options={{ headerShown: false }}
            />
          </Stack.Protected>

          <Stack.Protected guard={!isAuthenticated} redirectTo="(tabs)">
            <Stack.Screen
              name="login"
              options={{
                headerShown: false,
                gestureEnabled: false,
                animation: settings.reduceMotion ? "none" : "fade",
                animationDuration: 180,
              }}
            />
            <Stack.Screen
              name="register"
              options={{
                headerShown: false,
                gestureEnabled: false,
                animation: settings.reduceMotion ? "none" : "fade",
                animationDuration: 180,
              }}
            />
            <Stack.Screen
              name="forgot-password"
              options={{
                headerShown: false,
                animation: settings.reduceMotion ? "none" : "fade",
                animationDuration: 180,
              }}
            />
          </Stack.Protected>
          <Stack.Screen
            name="auth/callback"
            options={{
              headerShown: false,
              gestureEnabled: false,
              animation: "none",
            }}
          />
          <Stack.Screen
            name="+not-found"
            options={{
              headerShown: false,
              animation: "none",
            }}
          />
        </Stack>
      )}
      <AppSplashScreen visible={isLoading} />
      <AuthTransitionOverlay />
    </View>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <HeaderVisibilityProvider>
        <AuthProvider>
          <SettingsProvider>
            <ToastProvider>
              <ConfirmModalProvider>
                <RootNavigator />
              </ConfirmModalProvider>
            </ToastProvider>
          </SettingsProvider>
        </AuthProvider>
      </HeaderVisibilityProvider>
    </AppThemeProvider>
  );
}
