// The caregiver's weekly check: four plain questions about their own week, three answers each, no score. Saved through
// the local store and the outbox like every record of the user's own; nobody else reads it.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '../auth/AuthProvider';
import type { StrainSettings } from '../condition';
import { useModule } from '../condition/ConditionProvider';
import { useMinuteClock } from '../crisis/useMinuteClock';
import { mondayOf } from '../habits/week';
import { isMessageKey, useI18n } from '../i18n';
import { localDate } from '../lib/localDate';
import { showUrgentInfo } from '../redflags/urgentCare';
import { saveCarerCheck, useCarerCheck } from '../strain/carerCheckStore';
import type { Answer, CarerCheck } from '../strain/carerCheckStore';
import { BackButton } from '../ui/BackButton';
import { Button } from '../ui/Button';
import { ChoiceGroup } from '../ui/ChoiceGroup';
import { Notice } from '../ui/Notice';
import { Screen } from '../ui/Screen';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';

type Field = 'sleep' | 'ownTime' | 'overwhelmed' | 'health';
// The check's four columns by the pack's question keys; a key this build does not know is not asked.
const FIELD_OF: ReadonlyMap<string, Field> = new Map([
  ['sleep', 'sleep'],
  ['own_time', 'ownTime'],
  ['overwhelmed', 'overwhelmed'],
  ['health', 'health'],
]);
const ANSWERS: readonly Answer[] = [0, 1, 2];

export default function CarerCheckScreen(): React.JSX.Element | null {
  const { userId } = useAuth();
  const settings = useModule('strain');
  // Registered only for a signed-in account that follows caring for someone; this keeps the types honest.
  if (userId === null || settings === null) return null;
  return <Check key={userId} userId={userId} settings={settings} />;
}

function Check({ userId, settings }: { userId: string; settings: StrainSettings }): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const weekStart = mondayOf(localDate(useMinuteClock()));
  const saved = useCarerCheck(userId, weekStart);
  // What was tapped here, over what the week already holds: changing one answer keeps the rest.
  const [changed, setChanged] = useState<Partial<Record<Field, Answer>>>({});
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);
  const answers = new Map<Field, Answer>([
    ...(saved === null ? [] : ([['sleep', saved.sleep], ['ownTime', saved.ownTime], ['overwhelmed', saved.overwhelmed], ['health', saved.health]] as const)),
    ...(Object.entries(changed) as [Field, Answer][]),
  ]);
  const complete = answers.size === 4;

  const save = (): void => {
    const [sleep, ownTime, overwhelmed, health] = [answers.get('sleep'), answers.get('ownTime'), answers.get('overwhelmed'), answers.get('health')];
    if (sleep === undefined || ownTime === undefined || overwhelmed === undefined || health === undefined) return;
    const check: CarerCheck = { weekStart, sleep, ownTime, overwhelmed, health };
    try {
      saveCarerCheck(userId, check);
      setFailed(false);
      setDone(true);
    } catch {
      setFailed(true);
    }
  };

  const helpNow = (
    <Button
      testID="strain-help-now"
      variant="secondary"
      label={t('strain.help_now')}
      onPress={() => {
        showUrgentInfo();
      }}
    />
  );

  return (
    <Screen>
      <View style={styles.top}>
        <BackButton
          testID="strain-back"
          label={t('common.back')}
          onPress={() => {
            router.back();
          }}
        />
      </View>
      <Text accessibilityRole="header" style={[styles.title, { color: color.text }]}>
        {t('strain.title')}
      </Text>
      {done ? (
        <View testID="strain-done" style={styles.block}>
          <Text style={[styles.strong, { color: color.text }]}>{t('strain.done.title')}</Text>
          <Text style={[styles.body, { color: color.text }]}>{t('strain.done.body')}</Text>
          <Button
            label={t('support.title')}
            onPress={() => {
              router.push('/support');
            }}
          />
          {helpNow}
        </View>
      ) : (
        <View style={styles.block}>
          <Text style={[styles.sub, { color: color.textMuted }]}>{t('strain.intro')}</Text>
          {settings.questions.flatMap((question) => {
            const field = FIELD_OF.get(question);
            const label = `strain.q.${question}`;
            if (field === undefined || !isMessageKey(label)) return [];
            const value = answers.get(field);
            return [
              // The group's label is read by a screen reader only: the question is also shown above it.
              <View key={question} style={styles.question}>
                <Text style={[styles.strong, { color: color.text }]}>{t(label)}</Text>
              <ChoiceGroup<'0' | '1' | '2'>
                label={t(label)}
                layout="segmented"
                value={value === undefined ? null : (String(value) as '0' | '1' | '2')}
                onChange={(next) => {
                  setChanged((current) => ({ ...current, [field]: Number(next) as Answer }));
                }}
                choices={ANSWERS.flatMap((answer) => {
                  const name = settings.answers.at(answer);
                  const key = `strain.a.${name ?? ''}`;
                  return name === undefined || !isMessageKey(key) ? [] : [{ value: String(answer) as '0' | '1' | '2', label: t(key), testID: `strain-q-${question}-${name}` }];
                })}
              />
              </View>,
            ];
          })}
          {failed ? <Notice tone="danger" title={t('strain.error')} /> : null}
          <Button testID="strain-save" label={t('common.save')} disabled={!complete} onPress={save} />
          {helpNow}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { alignItems: 'flex-start' },
  title: { fontFamily: fonts.display, fontSize: type.display, lineHeight: 34 },
  block: { gap: space[3] },
  question: { gap: space[1] },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
