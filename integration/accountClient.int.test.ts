// The phone's account client against the local stack: the export arrives as a version 1 document, after a deletion
// Auth answers `user_not_found` to the old token, which is what `verifyAccount` and a 401 retry count as deleted, and a
// stale email sign-in is `verify`, then deleted with a fresh one from a second client. Needs `pnpm db:start` and `pnpm env:local`.

import type { SupabaseClient } from '@supabase/supabase-js';

import { deleteAccount, exportData, verifyAccount } from '../src/account/accountClient';
import { signInWithEmail } from '../src/auth/emailAuth';
import { sendVerifyCode, verifyCode, verifyPassword } from '../src/auth/reverify';
import type { Database } from '../src/lib/database.types';
import { ageSignIn, anonClient, createUser, deleteUser, latestEmailCode, loadIntegrationEnv, serviceClient, uniqueEmail } from './helpers';

loadIntegrationEnv();

const PASSWORD = 'Password123!';
let userId = '';
const agedUserIds: string[] = [];

afterAll(async () => {
  // Already gone when the deletion tests passed; a no-op then.
  if (userId !== '') await deleteUser(userId).catch(() => undefined);
  for (const id of agedUserIds) await deleteUser(id).catch(() => undefined);
});

test('export, then delete: the account exists, the export is version 1, and after the deletion it is gone, retry included', async () => {
  const email = uniqueEmail('account-client');
  userId = await createUser(email, PASSWORD);
  const client = anonClient();
  expect(await signInWithEmail(email, PASSWORD, client)).toEqual({ ok: true });

  expect(await verifyAccount(userId, client)).toBe('exists');
  const exported = await exportData(client);
  expect(exported.ok).toBe(true);
  if (exported.ok) {
    const document = JSON.parse(exported.json) as { schemaVersion: unknown; account: { email: unknown } };
    expect(document.schemaVersion).toBe(1);
    expect(document.account.email).toBe(email);
  }

  expect(await deleteAccount(client)).toEqual({ ok: true });

  expect(await verifyAccount(userId, client)).toBe('gone');
  // A retry after a lost answer, with the same token, still counts as deleted.
  expect(await deleteAccount(client)).toEqual({ ok: true });
});

/** A client whose session's sign-in is 11 minutes old, refreshed so its token says so. */
async function agedClient(label: string): Promise<{ id: string; email: string; client: SupabaseClient<Database>; token: string }> {
  const email = uniqueEmail(label);
  const id = await createUser(email, PASSWORD);
  agedUserIds.push(id);
  const client = anonClient();
  expect(await signInWithEmail(email, PASSWORD, client)).toEqual({ ok: true });
  ageSignIn((await client.auth.getSession()).data.session?.access_token ?? '', 11);
  const { data, error } = await client.auth.refreshSession();
  expect(error).toBeNull();
  return { id, email, client, token: data.session?.access_token ?? '' };
}

async function exists(id: string): Promise<boolean> {
  return (await serviceClient().auth.admin.getUserById(id)).error === null;
}

test('an aged email session gets verify, and the password on a second client deletes the account without touching the first session', async () => {
  const { id, email, client, token } = await agedClient('account-client-verify-password');

  expect(await deleteAccount(client)).toEqual({ ok: false, error: 'verify' });
  expect(await exists(id)).toBe(true);

  const verified = await verifyPassword(id, email, PASSWORD);
  expect(verified.ok).toBe(true);
  if (!verified.ok) return;
  expect((await client.auth.getSession()).data.session?.access_token).toBe(token);

  expect(await deleteAccount(client, verified.session)).toEqual({ ok: true });
  expect(await exists(id)).toBe(false);
});

test('the same with an emailed code: sendVerifyCode, the magic_link email, verifyCode', async () => {
  const { id, email, client, token } = await agedClient('account-client-verify-code');

  expect(await deleteAccount(client)).toEqual({ ok: false, error: 'verify' });
  expect(await sendVerifyCode(email)).toEqual({ ok: true });
  const verified = await verifyCode(id, email, await latestEmailCode(email));
  expect(verified.ok).toBe(true);
  if (!verified.ok) return;
  expect((await client.auth.getSession()).data.session?.access_token).toBe(token);

  expect(await deleteAccount(client, verified.session)).toEqual({ ok: true });
  expect(await exists(id)).toBe(false);
});

test('a wrong password is invalidCredentials, and a session for another account is refused before any deletion', async () => {
  const mine = await agedClient('account-client-verify-wrong');
  const other = await agedClient('account-client-verify-other');

  expect(await verifyPassword(mine.id, mine.email, 'Wrong-password-1')).toEqual({ ok: false, error: 'auth.error.invalidCredentials' });
  expect(await verifyPassword(mine.id, other.email, PASSWORD)).toEqual({ ok: false, error: 'auth.error.unknown' });
  expect(await exists(mine.id)).toBe(true);
  expect(await exists(other.id)).toBe(true);
});

test('a verified session that is itself stale is recent_sign_in, never another verify, and the account stays', async () => {
  const { id, client, token } = await agedClient('account-client-verify-stale');

  expect(await deleteAccount(client, { access_token: token, user: { id } })).toEqual({ ok: false, error: 'recent_sign_in' });
  expect(await verifyAccount(id, client)).toBe('exists');
});
