// Today: where the user stands now, then the cards of what they follow in the order that matters to them, with the start
// of an attack docked above the tabs. Following several, a selector shows one condition's cards; an open attack and the
// warnings sit above it. Everything reads the phone's local store but today's pressure row.
import { router } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { aiActive, needsAiReconsent } from '../../account/consent';
import { useAuth } from '../../auth/AuthProvider';
import { CareLogCard } from '../../care/CareLogCard';
import { CheckinCard } from '../../checkin/CheckinCard';
import { isCheckinDone, useCheckin, useCheckinDates } from '../../checkin/checkinStore';
import { hasModules } from '../../condition';
import { useCondition, useModule } from '../../condition/ConditionProvider';
import { useMinuteClock } from '../../crisis/useMinuteClock';
import { startEpisode, useEpisodes, useOpenEpisode } from '../../episodes/episodeStore';
import { HabitsCard } from '../../habits/HabitsCard';
import { useHabitWeeks } from '../../habits/useHabitWeeks';
import { firstEditableDate } from '../../habits/week';
import { WeekCard } from '../../habits/WeekCard';
import { isMessageKey, useI18n } from '../../i18n';
import { deviceTimeZone, localDate } from '../../lib/localDate';
import { useOncePerFocus } from '../../lib/useOncePerFocus';
import { SyncNotice } from '../../lib/sync/SyncNotice';
import { CompanionNoteCard } from '../../signals/CompanionNoteCard';
import { companionNote } from '../../signals/companionNote';
import { AccompanyCard } from '../../strain/AccompanyCard';
import { CarerCheckCard } from '../../strain/CarerCheckCard';
import { SupportCard } from '../../strain/SupportCard';
import type { Signal } from '../../signals';
import type { SignalActionKind } from '../../signals/signalText';
import { SignalsSection } from '../../signals/SignalsSection';
import { useTodaySignals } from '../../signals/useTodaySignals';
import { MedicationSummary, useMedicationMonth } from '../../today/MedicationSummary';
import { AttackCard, OverQuestion, StatusLine, lastEnd } from '../../today/StatusLine';
import type { TodayStatus } from '../../today/StatusLine';
import { todaySections } from '../../today/todaySections';
import type { TodaySection } from '../../today/todaySections';
import { useTodayView } from '../../today/useTodayView';
import { Button } from '../../ui/Button';
import { ChoiceGroup } from '../../ui/ChoiceGroup';
import { DockedScreen } from '../../ui/DockedScreen';
import { useMotion } from '../../ui/motion';
import { useTabBarInset } from '../../ui/TabBar';
import type { HabitSettings } from '../../condition';
import { fonts, radius, space, type } from '../../ui/theme';
import { useTheme } from '../../ui/themeContext';

// The device's zone: doses count by the calendar the user lives by, as on the cabinet.
// Every check-in date there could be, to tell whether anything was ever logged.
const EVER: readonly [string, string] = ['0000-01-01', '9999-12-31'];

function openCrisis(id: string): void {
  router.push({ pathname: '/crisis', params: { id } });
}

export default function Today(): React.JSX.Element | null {
  const { userId } = useAuth();
  // The tabs mount only for a signed-in user; this keeps the types honest.
  if (userId === null) return null;
  return <TodayScreen userId={userId} />;
}

/** The habits entry or its week; both read the same weeks, and the week card picks the day the entry opens on. */
function HabitsSection({
  part,
  userId,
  today,
  settings,
  askAlcohol,
  picked,
  onPick,
}: {
  part: 'habits' | 'week';
  userId: string;
  today: string;
  settings: HabitSettings;
  askAlcohol: boolean;
  picked: string | null;
  onPick: (localDate: string | null) => void;
}): React.JSX.Element {
  const weeks = useHabitWeeks(userId, today, settings);
  // A day picked before the date turned that is no longer open to correct falls back to today.
  const localDate = picked !== null && picked <= today && picked >= firstEditableDate(today) ? picked : today;
  if (part === 'week') return <WeekCard weeks={weeks} settings={settings} selected={localDate} onPickDay={onPick} />;
  return (
    <HabitsCard
      // A new day is a new entry: answers typed for one never land on another.
      key={localDate}
      userId={userId}
      today={today}
      localDate={localDate}
      settings={settings}
      askAlcohol={askAlcohol}
      onBackToToday={() => {
        onPick(null);
      }}
    />
  );
}

function TodayScreen({ userId }: { userId: string }): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const { profile } = useAuth();
  const pack = useCondition();
  // The attack's start and its cards: without the episodes module, none of them.
  const episodeSettings = useModule('episodes');
  const habitSettings = useModule('habits');
  const asksAlcohol = useModule('checkin') !== null;
  const tabInset = useTabBarInset();
  const insets = useSafeAreaInsets();
  const motion = useMotion();
  // A second tap before crisis mode covers Today would open it twice (and fade twice).
  const once = useOncePerFocus();
  // Ticks each minute and on every return to the app, so the date turns over at midnight and after a night away.
  const now = useMinuteClock();
  const day = localDate(now);
  // Keyed on the day rather than the minute, so the text is rebuilt only when the date turns over.
  const date = useMemo(
    () => new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${day}T12:00:00`)),
    [locale, day],
  );

  const episodes = useEpisodes(userId);
  const open = useOpenEpisode(userId);
  const checkin = useCheckin(userId, day);
  const anyCheckin = useCheckinDates(userId, EVER[0], EVER[1]).size > 0;
  const month = useMedicationMonth(userId, now, deviceTimeZone());
  const signals = useTodaySignals(userId, now, profile?.timezone ?? null);
  // Following several, `view` is the one whose cards show; following one, it is everything followed.
  const { view, followed, selected, select } = useTodayView(userId, open !== null);
  const several = followed.length > 1;
  // The status line and the companion note belong to the condition with attacks, the AI cards to the one with the companion.
  const viewEpisodes = hasModules(view, 'episodes');
  const companion = hasModules(view, 'companion');
  const aiOn = companion && aiActive(profile);
  // A warning acts for everything followed, whatever the selector shows.
  const aiOnAnywhere = hasModules(pack, 'companion') && aiActive(profile);
  const [habitDate, setHabitDate] = useState<string | null>(null);
  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const checkinRef = useRef<ComponentRef<typeof Text>>(null);
  const checkinY = useRef(0);

  const status: TodayStatus =
    open !== null
      ? { kind: 'running', episode: open }
      : episodes.length === 0 && !anyCheckin && !month.anyDose
        ? { kind: 'first' }
        : { kind: 'none', lastEnd: lastEnd(episodes) };

  const note = !viewEpisodes ? null : companionNote({ openEpisode: open !== null, rows: signals.rows, hasRecords: status.kind !== 'first' });

  const order = todaySections({ priority: profile?.priority ?? null, overuseLevel: month.level, checkinDone: isCheckinDone(checkin), pack: view });
  // Following several, the warnings are everyone's: they sit above the selector whatever it shows.
  const warnings = several && hasModules(pack, 'signals');
  const sections = several ? order.filter((section) => section !== 'signals') : order;

  const onSignalAction = (signal: Signal, kind: SignalActionKind): void => {
    if (kind === 'checkin' && !sections.includes('checkin')) {
      // The card is not on screen under this selection, so the warning opens the check-in itself.
      once(() => {
        router.push('/checkin');
      });
      return;
    }
    if (kind === 'checkin') {
      // Lands where the screen's first line sits, below the status bar and notch; reduced motion jumps rather than scrolls.
      scrollRef.current?.scrollTo({ y: Math.max(0, checkinY.current - insets.top - space[2]), animated: motion.level !== 'fade' });
      if (checkinRef.current !== null) AccessibilityInfo.sendAccessibilityEvent(checkinRef.current, 'focus');
      return;
    }
    once(() => {
      switch (kind) {
        case 'debrief': {
          const id = signal.kind === 'debrief_due' ? signal.evidence.episodeId : null;
          if (id === null) return;
          // The route carries the attack's id only; the chat asks its questions.
          if (aiOnAnywhere) router.push({ pathname: '/companion', params: { debrief: id } });
          else router.push({ pathname: '/episode/[id]', params: { id } });
          return;
        }
        case 'crisis': {
          const id = open?.id ?? (signal.kind === 'long_attack' ? signal.evidence.episodeId : null);
          if (id !== null) openCrisis(id);
          return;
        }
        case 'cabinet':
          router.push('/cabinet');
          return;
      }
    });
  };

  const renderSection = (section: TodaySection): React.JSX.Element => {
    switch (section) {
      case 'signals':
        return (
          <SignalsSection
            rows={signals.rows}
            empty={signals.empty}
            knownTriggers={profile?.knownTriggers ?? []}
            timeZone={signals.timeZone}
            onAction={onSignalAction}
          />
        );
      case 'medication':
        return <MedicationSummary month={month} />;
      case 'checkin':
        return <CheckinCard userId={userId} localDate={day} headingRef={checkinRef} />;
      case 'habits':
      case 'week':
        return habitSettings === null ? (
          <View />
        ) : (
          <HabitsSection part={section} userId={userId} today={day} settings={habitSettings} askAlcohol={!asksAlcohol} picked={habitDate} onPick={setHabitDate} />
        );
      case 'carelog':
        return <CareLogCard userId={userId} today={day} />;
      case 'strain':
        return <CarerCheckCard userId={userId} today={day} />;
      case 'accompany':
        return <AccompanyCard />;
      case 'support':
        return <SupportCard />;
    }
  };

  const dock =
    episodeSettings === null ? null : open === null ? (
      <Button
        testID="today-start-attack"
        label={t('today.start')}
        onPress={() => {
          // Written before the push, so crisis mode opens on a saved attack even if the app dies right after.
          once(() => {
            openCrisis(startEpisode(userId));
          });
        }}
      />
    ) : (
      <Button
        label={t('today.resume')}
        onPress={() => {
          once(() => {
            openCrisis(open.id);
          });
        }}
      />
    );

  return (
    <DockedScreen above={tabInset} dock={dock} scrollRef={scrollRef}>
      <View style={styles.head}>
        <Text style={[styles.small, { color: color.textMuted }]}>{date}</Text>
        {viewEpisodes ? <StatusLine status={status} now={now} /> : null}
      </View>
      {/* Onboarded, yet nothing this build knows is followed: a newer build has the rest. */}
      {followed.length === 0 ? <Text style={[styles.body, { color: color.text }]}>{t('today.update')}</Text> : null}
      <SyncNotice />
      {open === null || episodeSettings === null ? null : (
        <OverQuestion key={open.id} userId={userId} episode={open} now={now} settings={episodeSettings} />
      )}
      {several && open !== null && episodeSettings !== null ? <AttackCard userId={userId} episode={open} /> : null}
      {warnings ? renderSection('signals') : null}
      {/* While an attack is open its cards show and the selector waits. */}
      {several && open === null ? (
        <ChoiceGroup
          label={t('today.view.label')}
          layout="segmented"
          value={selected}
          choices={followed.flatMap((item) => {
            const key = `condition.name.${item.id}`;
            return isMessageKey(key) ? [{ value: item.id, label: t(key), testID: `today-view-${item.id}` }] : [];
          })}
          onChange={select}
        />
      ) : null}
      {note === null ? null : (
        <CompanionNoteCard
          state={note}
          now={now}
          timeZone={signals.timeZone}
          onReply={
            aiOn
              ? () => {
                  once(() => {
                    router.push('/companion');
                  });
                }
              : null
          }
        />
      )}
      {companion && profile !== null && !aiOn ? (
        <View style={[styles.card, styles.aiOff, { backgroundColor: color.surface, borderColor: color.border }]}>
          {/* On but awaiting an answer to a newer text: paused, with the way to answer it. */}
          {needsAiReconsent(profile) ? (
            <>
              <Text style={[styles.body, { color: color.text }]}>{t('consent.paused')}</Text>
              <Button
                testID="today-ai-reconsent"
                variant="secondary"
                label={t('companion.reconsent.open')}
                onPress={() => {
                  once(() => {
                    router.push('/ai-consent');
                  });
                }}
              />
            </>
          ) : (
            <Text style={[styles.body, { color: color.text }]}>{t('today.summary.ai_off')}</Text>
          )}
        </View>
      ) : null}
      {several || open === null || episodeSettings === null ? null : <AttackCard userId={userId} episode={open} />}
      {/* A new order snaps into place: no layout animation. */}
      {sections.map((section) => (
        <View
          key={section}
          onLayout={
            section === 'checkin'
              ? (event) => {
                  checkinY.current = event.nativeEvent.layout.y;
                }
              : undefined
          }
        >
          {renderSection(section)}
        </View>
      ))}
    </DockedScreen>
  );
}

const styles = StyleSheet.create({
  head: { gap: space[1] },
  small: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 21 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  card: { padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  aiOff: { gap: space[2] },
});
