// Mapped over `src/lib/supabase.ts` for the `integration` project (docs/testing.md#integration): the real one
// loads native modules, and every test passes its own client, so any use of the default path throws.
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';

import type { Database } from '../src/lib/database.types';
import { authStorageKeyFor } from '../src/lib/storedSession';

/** The real `createVerifyClient`'s options over the local stack: it keeps no storage, so it runs under plain Node. */
export function createVerifyClient(): SupabaseClient<Database> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
  return createClient<Database>(url, process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, storageKey: `${authStorageKeyFor(url)}-verify` },
  });
}

/** Same idea for `emailAuth.signOut`'s default storage cleanup: never meant to run here. */
export function clearPersistedAuth(): never {
  throw new Error(
    'integration/lib-supabase.stub.ts: `clearPersistedAuth` was used — the default client\'s storage does not exist in integration tests.',
  );
}

export const supabase = new Proxy(
  {},
  {
    get(): never {
      throw new Error(
        'integration/lib-supabase.stub.ts: `supabase` was used, but no integration test should rely on ' +
          'the default client — pass an explicit client (anonClient()/serviceClient() from ./helpers) instead.',
      );
    },
  },
);
