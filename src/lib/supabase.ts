import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import 'expo-sqlite/localStorage/install';
import { AppState } from 'react-native';

import { authStorageKeyFor, clearPersistedAuthIn, parseStoredSession } from './storedSession';
import type { StoredSession } from './storedSession';
import type { Database } from './database.types';
import { fetchWithTimeout } from './fetchWithTimeout';

// `expo-sqlite/localStorage/install` installs a SQLite-backed `localStorage` before `createClient` reads
// it (typed by the DOM lib). Expo inlines only literal `process.env.EXPO_PUBLIC_*` member expressions.
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (supabaseUrl === undefined) {
  throw new Error('Missing EXPO_PUBLIC_SUPABASE_URL environment variable.');
}
if (supabaseAnonKey === undefined) {
  throw new Error('Missing EXPO_PUBLIC_SUPABASE_ANON_KEY environment variable.');
}

// supabase-js's own default key, spelled out so `readStoredSession` and `clearPersistedAuth` use
// the same entries the client writes.
const authStorageKey = authStorageKeyFor(supabaseUrl);

// Narrowed copies: a function declaration doesn't see the checks above narrow the originals.
const url: string = supabaseUrl;
const anonKey: string = supabaseAnonKey;

export const supabase = createClient<Database>(url, anonKey, {
  auth: {
    storage: localStorage,
    storageKey: authStorageKey,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
  global: { fetch: fetchWithTimeout },
});

/**
 * A second client that keeps its session in memory only, for confirming it's the user before a deletion: a sign-in on
 * `supabase` would replace the stored session and fire the auth events (docs/app.md#account-deletion-on-the-phone).
 * Its own storage key keeps its auth lock apart from the main client's.
 */
export function createVerifyClient(): SupabaseClient<Database> {
  return createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: `${authStorageKey}-verify` },
    global: { fetch: fetchWithTimeout },
  });
}

/**
 * Read straight from storage: offline with an expired token supabase-js reports no session at launch
 * while still storing it and retrying, so this keeps the app signed in meanwhile.
 */
export function readStoredSession(): StoredSession | null {
  return parseStoredSession(localStorage.getItem(authStorageKey));
}

/** Deletes this client's persisted session entries, for a sign-out supabase-js can't complete. */
export function clearPersistedAuth(): void {
  clearPersistedAuthIn(localStorage, authStorageKey);
}

/**
 * Refreshes tokens only in the foreground (supabase-js's React Native guidance): in the background it
 * wastes battery and can throw once the request outlives the background window.
 */
export function startAuthAutoRefresh(): () => void {
  const subscription = AppState.addEventListener('change', (status) => {
    if (status === 'active') {
      void supabase.auth.startAutoRefresh();
    } else {
      void supabase.auth.stopAutoRefresh();
    }
  });
  return () => {
    subscription.remove();
  };
}
