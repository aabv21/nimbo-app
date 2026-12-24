// "Export my data" and "Delete my account" for one signed-in account: the file in the cache directory and its share
// sheet, and the deletion flow with its messages. The flows: docs/app.md#account-deletion-on-the-phone.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Alert } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import type { VerifiedSession } from '../auth/reverify';
import { useI18n } from '../i18n';
import { kvUserRefused } from '../lib/kv';
import { readStoredSession } from '../lib/supabase';
import type { MessageKey } from '../i18n';
import { useSyncState } from '../lib/sync/SyncProvider';
import { exportData, exportFileName } from './accountClient';
import { deletionMessage, runDeletion, sessionStillFor, signOutIfStill } from './deletionFlow';
import { removeExports } from './deviceFiles';

type Action = { run: () => void; busy: boolean; error: MessageKey | undefined };

/** Still this account's to write: not deleted on this phone and still the stored session's, so a late answer is dropped. */
function stillSignedIn(userId: string): boolean {
  try {
    return !kvUserRefused(userId) && readStoredSession()?.userId === userId;
  } catch {
    return false;
  }
}

/** Keeps state updates off a screen that unmounted mid-request (a deletion signs out). */
function useMounted(): { readonly current: boolean } {
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  return mounted;
}

/**
 * One flow at a time, from an export's start or a delete tap until it ends. `reauth` in either flow, and a deletion's
 * `recent_sign_in`, is an Alert, since the local sign-out takes the screen away; a deletion's `verify` turns `verifying`
 * on for the screen's confirm-it's-you form, whose session `runVerified` retries with. The day's spent exports have their
 * own message, any other export failure one shared message, and other deletion failures stay on the screen with their
 * message. Neither the file's name nor its content is ever logged.
 */
export function usePrivacyActions(userId: string): {
  exporting: Action & { fileUri: string | null; share: () => void };
  deleting: Action & { verifying: boolean; runVerified: (session: VerifiedSession) => void };
} {
  const { t } = useI18n();
  const { email } = useAuth();
  const { outboxFor } = useSyncState();
  const mounted = useMounted();
  const active = useRef(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState<MessageKey | undefined>(undefined);
  const [fileUri, setFileUri] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<MessageKey | undefined>(undefined);
  // Stays on once asked: a failed verified retry keeps the form, with its message.
  const [verifying, setVerifying] = useState(false);

  const failExport = useCallback(
    (key: MessageKey = 'export.error') => {
      setExportError(key);
      AccessibilityInfo.announceForAccessibility(t(key));
    },
    [t],
  );

  const runExport = useCallback(() => {
    if (active.current) return;
    active.current = true;
    setExportError(undefined);
    setExportBusy(true);
    void (async () => {
      let uri: string | null = null;
      let failure: MessageKey = 'export.error';
      try {
        const outcome = await exportData();
        if (!outcome.ok && outcome.error === 'reauth') {
          // As for a deletion: an Alert, since the local sign-out takes the screen away. The flow stays taken until the
          // sign-out ends, so a second tap starts nothing meanwhile.
          if (sessionStillFor(userId)) {
            Alert.alert(t('export.error.reauth'));
            AccessibilityInfo.announceForAccessibility(t('export.error.reauth'));
          }
          await signOutIfStill(userId);
          active.current = false;
          if (mounted.current) setExportBusy(false);
          return;
        }
        // The day's exports are spent: its own message, since a retry today cannot help.
        if (!outcome.ok && outcome.error === 'over_quota') failure = 'export.error.limit';
        // Signed out, deleted or left meanwhile: the health data is dropped, never written to a file.
        if (outcome.ok && mounted.current && stillSignedIn(userId)) {
          // Only the newest copy of the data stays in the cache directory.
          removeExports();
          const file = new File(Paths.cache, exportFileName());
          await file.write(outcome.json);
          uri = file.uri;
        }
      } catch {
        uri = null;
      }
      active.current = false;
      if (!mounted.current) return;
      setExportBusy(false);
      setFileUri(uri);
      if (uri === null) failExport(failure);
      else AccessibilityInfo.announceForAccessibility(t('export.ready'));
    })();
  }, [userId, t, mounted, failExport]);

  const share = useCallback(() => {
    if (fileUri === null || active.current) return;
    active.current = true;
    setExportError(undefined);
    void (async () => {
      let shared = false;
      try {
        if (await Sharing.isAvailableAsync()) {
          await Sharing.shareAsync(fileUri, { mimeType: 'application/json', UTI: 'public.json', dialogTitle: t('export.title') });
          shared = true;
        }
      } catch {
        shared = false;
      }
      active.current = false;
      if (mounted.current && !shared) failExport();
    })();
  }, [fileUri, t, mounted, failExport]);

  const startDelete = useCallback(
    (verified?: VerifiedSession) => {
      if (active.current) return;
      active.current = true;
      setDeleteError(undefined);
      setDeleteBusy(true);
      void (async () => {
        const answer = await runDeletion(userId, outboxFor(userId), verified);
        // The form needs the account's email; without one the user signs in again, as for `reauth`, never a dead end.
        const noEmail = answer === 'verify' && email === null;
        if (noEmail) await signOutIfStill(userId);
        const result = noEmail ? 'reauth' : answer;
        active.current = false;
        if (result === 'verify') {
          if (!mounted.current) return;
          setDeleteBusy(false);
          setVerifying(true);
          AccessibilityInfo.announceForAccessibility(t('delete.verify.title'));
          return;
        }
        const message = deletionMessage(result);
        if ((result === 'reauth' || result === 'recent_sign_in') && message !== undefined) {
          // Never shown to another account that signed in while the request was out.
          if (sessionStillFor(userId)) {
            Alert.alert(t(message));
            AccessibilityInfo.announceForAccessibility(t(message));
          }
          if (mounted.current) setDeleteBusy(false);
          return;
        }
        if (!mounted.current) return;
        setDeleteBusy(false);
        if (message !== undefined) {
          setDeleteError(message);
          AccessibilityInfo.announceForAccessibility(t(message));
        }
      })();
    },
    [userId, email, outboxFor, mounted, t],
  );

  // A wrapper, so a press event never reaches `startDelete` as a session.
  const runDelete = useCallback(() => {
    startDelete();
  }, [startDelete]);

  return {
    exporting: { run: runExport, busy: exportBusy, error: exportError, fileUri, share },
    deleting: { run: runDelete, busy: deleteBusy, error: deleteError, verifying, runVerified: startDelete },
  };
}
