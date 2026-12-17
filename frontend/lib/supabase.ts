import 'react-native-get-random-values';
import { AppState, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import { LargeSecureStore } from './largeSecureStore';

// Must be referenced as process.env.EXPO_PUBLIC_X (static) so Expo inlines them at build time.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  throw new Error(
    'Falta configurar EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY (ver frontend/README.md).',
  );
}

export const supabase = createClient(url, anonKey, {
  auth: {
    // expo-secure-store has no web implementation: use supabase's default (localStorage) there.
    ...(Platform.OS !== 'web' && { storage: new LargeSecureStore(SecureStore, AsyncStorage) }),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Password-recovery OTP creates a session: keep it out of the main client so it can never
// open the app (or survive a kill). In-memory only, never refreshed.
export const recoverySupabase = createClient(url, anonKey, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: 'kiwi-recovery' },
});

AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});
