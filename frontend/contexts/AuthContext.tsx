import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { authService, type User } from '@/services/auth';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Available immediately from the session, so a failed/slow profile fetch never blocks or logs out.
function baseUser(u: SupabaseUser): User {
  const meta = u.user_metadata ?? {};
  return {
    id: u.id,
    email: u.email ?? '',
    full_name: meta.full_name ?? null,
    phone: meta.phone ?? null,
    ci_number: null,
    kyc_status: null,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadProfile = useCallback(async (id: string) => {
    try {
      const profile = await authService.getProfile(id);
      // A failed lookup (null) must not erase a status we already know.
      setUser((prev) => (prev && prev.id === id ? { ...prev, ...profile, kyc_status: profile.kyc_status ?? prev.kyc_status } : prev));
    } catch (error) {
      console.warn('No se pudo cargar el perfil:', error);
    }
  }, []);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Never await supabase calls in this callback (it holds the auth lock: deadlock). Defer instead.
      setUser((prev) => (session ? (prev?.id === session.user.id ? prev : baseUser(session.user)) : null));
      setIsLoading(false);
      if (session && (event === 'INITIAL_SESSION' || event === 'SIGNED_IN')) {
        setTimeout(() => loadProfile(session.user.id), 0);
      }
    });
    return () => data.subscription.unsubscribe();
  }, [loadProfile]);

  const logout = useCallback(async () => {
    await authService.signOut();
  }, []);

  const refreshUser = useCallback(async () => {
    if (user) await loadProfile(user.id);
  }, [user, loadProfile]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
