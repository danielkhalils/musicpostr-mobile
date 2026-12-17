import { ensureOAuthUserProfile } from '@/services/auth.service';
import { isSupabaseConfigured, supabase } from '@/services/supabase';
import { UserProfileData, updateProfile as updateProfileInDb } from '@/services/profile.service';
import { Session, User } from '@supabase/supabase-js';
import React, { createContext, useContext, useEffect, useState } from 'react';

export type UserProfile = UserProfileData;

interface AuthContextData {
  session: Session | null;
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  authTransitionMessage: string | null;
  setAuthTransitionMessage: (msg: string | null) => void;
  signOut: (reason?: 'logout' | 'switch') => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfileData: (updates: Partial<UserProfileData>) => Promise<{ success: boolean; error?: any }>;
}

const AuthContext = createContext<AuthContextData>({
  session: null,
  user: null,
  profile: null,
  isLoading: true,
  authTransitionMessage: null,
  setAuthTransitionMessage: () => {},
  signOut: async () => {},
  refreshProfile: async () => {},
  updateProfileData: async () => ({ success: false }),
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authTransitionMessage, setAuthTransitionMessage] = useState<string | null>(null);

  // Função para buscar os dados extras da tabela profiles no Supabase
  // (criando automaticamente o perfil caso seja o primeiro login via Google OAuth)
  const fetchUserProfile = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (!error && data) {
        setProfile(data);
        return;
      }

      await ensureOAuthUserProfile('google');

      const { data: createdProfile } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', userId)
        .maybeSingle();

      if (createdProfile) {
        setProfile(createdProfile);
      }
    } catch {
      // Falha silenciosa ou tratamento de rede
    }
  };

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoading(false);
      return;
    }

    let isMounted = true;

    // 1. Busca a sessão atual assim que o app abre
    supabase.auth
      .getSession()
      .then(async ({ data: { session } }) => {
        if (!isMounted) return;
        setSession(session);
        if (session?.user) {
          await fetchUserProfile(session.user.id);
        }
        if (isMounted) {
          setIsLoading(false);
        }
      })
      .catch(() => {
        if (isMounted) {
          setIsLoading(false);
        }
      });

    // 2. Ouve alterações na autenticação (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (!isMounted) return;
        if (event === 'SIGNED_IN') {
          setAuthTransitionMessage('Entrando na sua conta...');
        }
        setSession(session);
        if (session?.user) {
          await fetchUserProfile(session.user.id);
        } else {
          setProfile(null);
        }
        if (isMounted) {
          setIsLoading(false);
          if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
            setAuthTransitionMessage(null);
          }
        }
      }
    );

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async (reason: 'logout' | 'switch' = 'logout') => {
    setAuthTransitionMessage(
      reason === 'switch' ? 'Trocando de conta...' : 'Saindo da conta...'
    );
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) {
        await supabase.auth.signOut();
      }
    } catch {
      try {
        await supabase.auth.signOut({ scope: 'local' });
      } catch {
        // Garante limpeza do estado local mesmo offline
      }
    } finally {
      setSession(null);
      setProfile(null);
      setAuthTransitionMessage(null);
    }
  };

  const refreshProfile = async () => {
    if (session?.user) {
      await fetchUserProfile(session.user.id);
    }
  };

  const updateProfileData = async (updates: Partial<UserProfileData>) => {
    if (!session?.user) return { success: false, error: 'Usuário não autenticado' };
    const res = await updateProfileInDb(session.user.id, updates);
    if (res.success && res.data) {
      setProfile(res.data);
    }
    return res;
  };

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        profile,
        isLoading,
        authTransitionMessage,
        setAuthTransitionMessage,
        signOut: handleSignOut,
        refreshProfile,
        updateProfileData,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);