// Profile's "What I follow": the same choices as the first screen, with at least one kept on. Turning off a condition
// that brings reminders, warnings or the AI asks first and then stops them, in an order a failure cannot leave half-done.
import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import { CONDITION_IDS, hasModules } from '../condition';
import type { ConditionPack } from '../condition';
import { useFollowed } from '../condition/ConditionProvider';
import { useOpenEpisode } from '../episodes/episodeStore';
import { isMessageKey, useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { ConditionChoices } from './ConditionChoices';
import { setAiConsent } from './profileRepository';
import { useFollowing } from './useFollowing';

/** Whether turning `pack` off stops something on the phone or the server that the person should hear about first. */
function stopsSomething(pack: ConditionPack): boolean {
  return hasModules(pack, 'cabinet') || hasModules(pack, 'signals') || hasModules(pack, 'companion');
}

/** `onConfirmShown` gets the confirmation's offset inside this component once it is laid out, so the screen can scroll to it. */
export function FollowSetting({ userId, onConfirmShown }: { userId: string; onConfirmShown?: (offset: number) => void }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const { profile, patchProfile } = useAuth();
  const { following, save, saving, failed } = useFollowing();
  const followed = useFollowed();
  const openAttack = useOpenEpisode(userId) !== null;
  const [notice, setNotice] = useState<'one' | 'blocked' | null>(null);
  // The condition being turned off, while the person reads what stops.
  const [asking, setAsking] = useState<ConditionPack | null>(null);
  const [stopping, setStopping] = useState(false);
  // Why the condition is still on: nothing changed, or the AI was already withdrawn when the profile write failed.
  const [stillOn, setStillOn] = useState<'unchanged' | 'aiOff' | null>(null);
  const known = CONDITION_IDS.filter((id) => following.includes(id));

  const nameOf = (id: string): string => {
    const key = `condition.name.${id}`;
    return isMessageKey(key) ? t(key) : id;
  };

  const onChange = (next: readonly string[]): void => {
    setNotice(null);
    setStillOn(null);
    if (next.length === 0) {
      setNotice('one');
      return;
    }
    const removed = followed.find((pack) => !next.includes(pack.id));
    if (removed === undefined || !stopsSomething(removed)) {
      void save(next);
      return;
    }
    // An open attack is ended first: its record, its reminders and its warnings all hang from the condition.
    if (hasModules(removed, 'episodes') && openAttack) {
      setNotice('blocked');
      return;
    }
    setAsking(removed);
  };

  const turnOff = async (pack: ConditionPack): Promise<void> => {
    setStopping(true);
    setStillOn(null);
    let withdrew = false;
    try {
      // The AI consent goes first: were it left on after the condition is gone, nothing in Profile could withdraw it.
      if (hasModules(pack, 'companion') && profile?.aiEnabled === true) {
        const withdrawn = await setAiConsent(false, locale);
        if (!withdrawn.ok) {
          setStillOn('unchanged');
          return;
        }
        withdrew = true;
        patchProfile({
          aiEnabled: withdrawn.value.aiEnabled,
          aiConsentAnsweredAt: withdrawn.value.aiConsentAnsweredAt,
          aiConsentVersion: withdrawn.value.aiConsentVersion,
        });
      }
      // One write removes the condition and, where its warnings used the approximate area, erases it.
      const saved = await save(
        known.filter((id) => id !== pack.id),
        hasModules(pack, 'signals') ? { coarseLocation: null } : {},
      );
      if (!saved) {
        setStillOn(withdrew ? 'aiOff' : 'unchanged');
        return;
      }
      // The reminders follow the cabinet: with it gone from the pack, the root layout cancels them.
      setAsking(null);
      AccessibilityInfo.announceForAccessibility(t('common.done'));
    } finally {
      setStopping(false);
    }
  };

  return (
    <View style={styles.root}>
      <ConditionChoices selected={known} onChange={onChange} disabled={saving || stopping || asking !== null} />
      {notice === null ? null : <Notice tone="info" title={t(notice === 'one' ? 'profile.follow.one' : 'profile.follow.blocked')} />}
      {failed && asking === null ? <Notice tone="danger" title={t('profile.follow.failed')} /> : null}
      {asking === null ? null : (
        <View
          testID="profile-follow-off"
          // It opens under the choices, often below the fold and behind the tab bar: the screen brings it into view.
          onLayout={(event) => {
            onConfirmShown?.(event.nativeEvent.layout.y);
          }}
          style={[styles.confirm, { backgroundColor: color.surface, borderColor: color.border }]}
        >
          <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
            {t('profile.follow.off.title', { name: nameOf(asking.id) })}
          </Text>
          <Text style={[styles.body, { color: color.text }]}>{t('profile.follow.off.body')}</Text>
          {stillOn === null ? null : (
            <Notice tone="danger" title={t(stillOn === 'aiOff' ? 'profile.follow.off.partial' : 'profile.follow.off.failed', { name: nameOf(asking.id) })} />
          )}
          <Button
            testID="profile-follow-off-confirm"
            label={t('profile.follow.off.confirm')}
            loading={stopping}
            loadingLabel={t('common.saving')}
            onPress={() => {
              void turnOff(asking);
            }}
          />
          <Button
            variant="secondary"
            label={t('common.cancel')}
            disabled={stopping}
            onPress={() => {
              setAsking(null);
              setStillOn(null);
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: space[3] },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodySemiBold, fontSize: type.body, lineHeight: 24 },
  confirm: { gap: space[3], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
});
