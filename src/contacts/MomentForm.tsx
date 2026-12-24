// Writing a difficult moment in a record someone shares. Kept in this component's state only: nothing is queued or
// stored, so a save that fails leaves what was typed on screen and nowhere else.
import { randomUUID } from 'expo-crypto';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { careLabel } from '../care/PatternBlock';
import { Chip } from '../checkin/Chip';
import { matchRecordSigns } from '../condition';
import type { CareLogSettings, CatalogItem } from '../condition';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { TextField } from '../ui/TextField';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { logMoment } from './contactsRepository';
import { formatDay } from './format';

const DAY_MS = 86_400_000;
/** The days a moment can be written for from the form: the owner's today and the six before it. */
const DAYS_BACK = [0, 1, 2, 3, 4, 5, 6] as const;
const MAX_KINDS = 3;
const DISTRESS = [1, 2, 3] as const;
const DISTRESS_KEY = ['care.distress.1', 'care.distress.2', 'care.distress.3'] as const;

type Problem = 'refused' | 'limit' | 'offline' | 'error';
const PROBLEM_KEY: ReadonlyMap<Problem, MessageKey> = new Map([
  ['refused', 'moment.refused'],
  ['limit', 'moment.limit'],
  ['offline', 'moment.offline'],
  ['error', 'moment.error'],
]);

function daysBefore(today: string, days: number): string {
  return new Date(Date.parse(`${today}T12:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);
}

function Question({ label, help, children }: { label: string; help?: string; children: React.ReactNode }): React.JSX.Element {
  const { color } = useTheme();
  return (
    <View style={styles.question}>
      <Text style={[styles.label, { color: color.text }]}>{label}</Text>
      {help === undefined ? null : <Text style={[styles.sub, { color: color.textMuted }]}>{help}</Text>}
      <View style={styles.chips}>{children}</View>
    </View>
  );
}

export function MomentForm({
  grantId,
  today,
  settings,
  checkOwn,
  onSigns,
  onDone,
}: {
  grantId: string;
  /** The owner's calendar day, from their record: "Today" is theirs, not this phone's. */
  today: string;
  settings: CareLogSettings;
  /** The writer's own red-flag check, which opens their urgent care on a hit. It never holds the note back. */
  checkOwn: (text: string) => boolean;
  /** The note describes a sign that needs care now for the person: the record's urgent help opens, and the save goes on. */
  onSigns: () => void;
  /** `saved`: the moment is in the record. False: the form was closed. */
  onDone: (saved: boolean) => void;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  // One id per form: the same moment sent again after a lost answer is saved once.
  const [id] = useState(() => randomUUID());
  const [daysBack, setDaysBack] = useState(0);
  const [dayPart, setDayPart] = useState<string | null>(null);
  const [kinds, setKinds] = useState<readonly string[]>([]);
  const [distress, setDistress] = useState<1 | 2 | 3 | null>(null);
  const [before, setBefore] = useState<readonly string[]>([]);
  const [helped, setHelped] = useState<readonly string[]>([]);
  const [length, setLength] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  // State updates land after the tap that set them: this stops a second tap sent before the first re-render.
  const sending = useRef(false);
  const ready = dayPart !== null && kinds.length > 0 && distress !== null;

  const toggle = (list: readonly string[], key: string, max?: number): readonly string[] =>
    list.includes(key) ? list.filter((item) => item !== key) : max !== undefined && list.length >= max ? list : [...list, key];

  const save = async (): Promise<void> => {
    if (dayPart === null || distress === null || kinds.length === 0 || sending.current) return;
    const text = note.trim();
    if (text !== '') {
      // Like every free text. The writer's signs are first-person phrases, and a note about someone else can hold one of
      // their words, so a hit opens their urgent care and the save goes on.
      checkOwn(text);
      if (matchRecordSigns(text, settings.recordSigns).length > 0) onSigns();
    }
    sending.current = true;
    setSaving(true);
    setProblem(null);
    try {
      const result = await logMoment(grantId, { id, localDate: daysBefore(today, daysBack), dayPart, kinds, distress, before, helped, length, note: text === '' ? null : text });
      if (!result.ok) setProblem(result.kind === 'network' ? 'offline' : 'error');
      else if (result.value === 'saved') onDone(true);
      else setProblem(result.value);
    } finally {
      sending.current = false;
      setSaving(false);
    }
  };

  // `idOf` gives each chip its id as a literal template at the call, where the flows' id check can read it.
  const chips = (
    catalog: readonly CatalogItem[],
    idOf: (key: string) => { testID: string },
    selected: (key: string) => boolean,
    onPress: (key: string) => void,
    role: 'radio' | 'checkbox',
  ): React.JSX.Element[] =>
    catalog.flatMap((item) => {
      const label = careLabel(catalog, item.key, t);
      return label === null
        ? []
        : [
            <Chip
              key={item.key}
              {...idOf(item.key)}
              role={role}
              label={label}
              selected={selected(item.key)}
              onPress={() => {
                onPress(item.key);
              }}
            />,
          ];
    });

  return (
    <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
      <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
        {t('shared.write')}
      </Text>
      {/* Said every time: someone made a writer long after they accepted the code was never asked again. */}
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('moment.intro')}</Text>
      <Question label={t('moment.day')}>
        {DAYS_BACK.map((days) => (
          <Chip
            key={days}
            testID={days === 0 ? 'moment-day-today' : days === 1 ? 'moment-day-yesterday' : `moment-day-${String(days)}`}
            role="radio"
            label={days === 0 ? t('moment.day.today') : days === 1 ? t('moment.day.yesterday') : formatDay(daysBefore(today, days), locale)}
            selected={daysBack === days}
            onPress={() => {
              setDaysBack(days);
            }}
          />
        ))}
      </Question>
      <Question label={t('moment.part')}>{chips(settings.dayParts, (key) => ({ testID: `moment-part-${key}` }), (key) => dayPart === key, setDayPart, 'radio')}</Question>
      <Question label={t('moment.kinds')} help={t('moment.kinds.help')}>
        {chips(
          settings.kinds,
          (key) => ({ testID: `moment-kind-${key}` }),
          (key) => kinds.includes(key),
          (key) => {
            setKinds((list) => toggle(list, key, MAX_KINDS));
          },
          'checkbox',
        )}
      </Question>
      <Question label={t('moment.distress')}>
        {DISTRESS.map((level) => (
          <Chip
            key={level}
            testID={`moment-distress-${String(level)}`}
            role="radio"
            label={t(DISTRESS_KEY[level - 1] ?? 'care.distress.2')}
            selected={distress === level}
            onPress={() => {
              setDistress(level);
            }}
          />
        ))}
      </Question>
      <Text style={[styles.sub, { color: color.textMuted }]}>{t('common.optional')}</Text>
      <Question label={t('moment.before')}>
        {chips(
          settings.before,
          (key) => ({ testID: `moment-before-${key}` }),
          (key) => before.includes(key),
          (key) => {
            setBefore((list) => toggle(list, key));
          },
          'checkbox',
        )}
      </Question>
      <Question label={t('moment.helped')}>
        {chips(
          settings.helped,
          (key) => ({ testID: `moment-helped-${key}` }),
          (key) => helped.includes(key),
          (key) => {
            setHelped((list) => toggle(list, key));
          },
          'checkbox',
        )}
      </Question>
      <Question label={t('moment.length')}>
        {chips(
          settings.lengths,
          (key) => ({ testID: `moment-length-${key}` }),
          (key) => length === key,
          (key) => {
            setLength((current) => (current === key ? null : key));
          },
          'checkbox',
        )}
      </Question>
      <TextField testID="moment-note" label={t('moment.note')} help={t('moment.note.help')} value={note} onChangeText={setNote} maxLength={settings.noteMax} multiline />
      {problem === null ? null : <Notice {...(problem === 'refused' ? { testID: 'moment-refused' } : {})} tone="danger" title={t(PROBLEM_KEY.get(problem) ?? 'moment.error')} />}
      <Button
        testID="moment-save"
        label={t('common.save')}
        disabled={!ready}
        loading={saving}
        loadingLabel={t('common.saving')}
        onPress={() => {
          void save();
        }}
      />
      <Button
        variant="secondary"
        label={t('common.cancel')}
        disabled={saving}
        onPress={() => {
          onDone(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: space[3], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  question: { gap: space[1] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  label: { fontFamily: fonts.bodyBold, fontSize: type.label, lineHeight: 20 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
