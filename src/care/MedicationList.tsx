// The care record's medication list: what is on it, what was retired, and the form that adds or edits one entry. A
// record of what people wrote: it gives no dose of its own and no schedule. It reads and saves through its props and
// imports no repository, so the person's screen and a contact's show the same list.
import { randomUUID } from 'expo-crypto';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { CareLogSettings } from '../condition';
import type { CareMedicationDraft, ListOutcome } from '../contacts/contactsRepository';
import { formatDay, formatMonth } from '../contacts/format';
import type { SharedCareMedication } from '../contacts/sharedRecord';
import { useI18n } from '../i18n';
import type { MessageKey } from '../i18n';
import { Button } from '../ui/Button';
import { Notice } from '../ui/Notice';
import { TextField } from '../ui/TextField';
import { fonts, radius, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { RemoveAsk } from './RemoveAsk';

/** `offline`: the save could not be sent. `failed`: it was sent and not taken. */
export type ListSaveOutcome = ListOutcome | 'offline' | 'failed';
type Problem = Exclude<ListSaveOutcome, 'saved'>;
const PROBLEM_KEY: ReadonlyMap<Problem, MessageKey> = new Map([
  ['refused', 'care.med.refused'],
  ['limit', 'care.sheet.limit'],
  ['full', 'care.med.full'],
  ['offline', 'care.med.offline'],
  ['failed', 'care.med.error'],
]);

/** The form's fields as typed. `id` is made once for a new entry, so a save sent again is the same entry. */
interface Draft {
  id: string;
  name: string;
  doseText: string;
  month: string;
  year: string;
  /** Not yet in the record: what is typed is the writer's own words, nothing of the record. */
  isNew: boolean;
}

/** What a reader who may change the list is given; without it the list is only read. */
export interface ListEditing {
  /** The check every free text passes. A hit opens urgent care and the save goes on. */
  checkText: (text: string) => void;
  /** Saves one entry whole and, when it was saved, reads the list again. */
  onSave: (entry: CareMedicationDraft) => Promise<ListSaveOutcome>;
  /** Only the person deletes an entry, with what was noted for it. Resolves false when nothing could be sent. */
  onRemove?: (id: string) => Promise<boolean>;
}

/** One line of text: a tab or a line break pasted in is a space, and the ends are trimmed. */
const oneLine = (text: string): string => text.replace(/\p{Cc}+/gu, ' ').trim();

/** `YYYY-MM` from the two fields; null when both are empty; undefined when they are not a month up to `today`'s. */
function sinceOf(month: string, year: string, today: string): string | null | undefined {
  const [m, y] = [month.trim(), year.trim()];
  if (m === '' && y === '') return null;
  if (!/^\d{1,2}$/.test(m) || !/^\d{4}$/.test(y) || Number(m) < 1 || Number(m) > 12 || Number(y) < 1900) return undefined;
  const since = `${y}-${m.padStart(2, '0')}`;
  return since > today.slice(0, 7) ? undefined : since;
}

export function MedicationList({
  medications,
  settings,
  today,
  edit: editing,
  formOnly = false,
  onTyping,
  authors,
  testID,
}: {
  /** Every entry, by name, the retired ones included. */
  medications: readonly SharedCareMedication[];
  settings: CareLogSettings;
  /** The owner's calendar day: "since" is not after its month. */
  today: string;
  /** Absent for a reader who may not change the list, and while what is shown is the copy on this phone. */
  edit?: ListEditing;
  /** Only the form, with nothing of the record around it: a contact's read failed while a new entry was being typed. */
  formOnly?: boolean;
  /** Whether a new entry is being typed, so a contact's screen knows there are words of the writer's to keep. */
  onTyping?: (typing: boolean) => void;
  /** Who saved each entry last, by the label the owner gave, per entry id: only the owner's own screen passes it. */
  authors?: ReadonlyMap<string, string>;
  testID: string;
}): React.JSX.Element {
  const { t, locale } = useI18n();
  const { color } = useTheme();
  const [opened, setDraft] = useState<Draft | null>(null);
  // An entry being edited that is no longer in the list read after it: its form closes, since saving it would bring the
  // entry back with nothing noted for it.
  const draft = opened !== null && (opened.isNew || medications.some((entry) => entry.id === opened.id)) ? opened : null;
  const [invalid, setInvalid] = useState<{ name: boolean; since: boolean }>({ name: false, since: false });
  /** The entry a tap is being sent for, or `form` for the form's save. */
  const [busy, setBusy] = useState<string | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  // State updates land after the tap that set them: this stops a second tap sent before the first re-render.
  const sending = useRef(false);
  const enabled = editing !== undefined;
  const onRemove = editing?.onRemove;
  const typing = draft?.isNew === true;
  useEffect(() => {
    onTyping?.(typing);
  }, [typing, onTyping]);

  const send = async (entry: CareMedicationDraft, from: string): Promise<void> => {
    if (sending.current || editing === undefined) return;
    sending.current = true;
    setBusy(from);
    setProblem(null);
    try {
      const outcome = await editing.onSave(entry);
      if (outcome !== 'saved') setProblem(outcome);
      else if (from === 'form') setDraft(null);
    } finally {
      sending.current = false;
      setBusy(null);
    }
  };

  const save = (): void => {
    if (draft === null) return;
    const name = oneLine(draft.name);
    const doseText = oneLine(draft.doseText);
    const since = sinceOf(draft.month, draft.year, today);
    setInvalid({ name: name === '', since: since === undefined });
    if (name === '' || since === undefined) return;
    editing?.checkText(doseText === '' ? name : `${name}\n${doseText}`);
    // Nothing about retired: the entry stays on the list or off it, whatever happened to it since this form opened.
    void send({ id: draft.id, name, doseText: doseText === '' ? null : doseText, sinceMonth: since }, 'form');
  };

  const open = (next: Draft): void => {
    setDraft(next);
    setInvalid({ name: false, since: false });
    setProblem(null);
  };
  const edit = (entry: SharedCareMedication): void => {
    const [year = '', month = ''] = entry.sinceMonth?.split('-') ?? [];
    open({ id: entry.id, name: entry.name, doseText: entry.doseText ?? '', month: month === '' ? '' : String(Number(month)), year, isNew: false });
  };
  /** The entry as it is, on the list or off it. */
  const move = (entry: SharedCareMedication, retired: boolean): void => {
    void send({ id: entry.id, name: entry.name, doseText: entry.doseText, sinceMonth: entry.sinceMonth, retired }, entry.id);
  };

  const row = (entry: SharedCareMedication): React.JSX.Element => {
    const line = [
      entry.name,
      entry.doseText,
      entry.sinceMonth === null ? null : t('care.med.since', { month: formatMonth(entry.sinceMonth, locale) }),
      // With its year once that is not this one: a retired entry stays on the record for years.
      entry.retiredOn === null ? null : t('care.med.retired_on', { date: formatDay(entry.retiredOn, locale, entry.retiredOn.slice(0, 4) !== today.slice(0, 4)) }),
    ].filter((piece) => piece !== null);
    const author = authors?.get(entry.id);
    return (
      <View key={entry.id} testID={`${testID}-entry`} style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
        <Text style={[styles.body, { color: color.text }]}>{line.join(' · ')}</Text>
        {author === undefined ? null : <Text style={[styles.sub, { color: color.textMuted }]}>{author}</Text>}
        {!enabled ? null : entry.retiredOn === null ? (
          <>
            <Button
              testID="med-edit"
              variant="secondary"
              label={t('common.edit')}
              onPress={() => {
                edit(entry);
              }}
            />
            <Button
              testID="med-retire"
              variant="secondary"
              label={t('care.med.retire')}
              loading={busy === entry.id}
              loadingLabel={t('common.saving')}
              onPress={() => {
                move(entry, true);
              }}
            />
          </>
        ) : (
          <Button
            testID="med-restore"
            variant="secondary"
            label={t('care.med.restore')}
            loading={busy === entry.id}
            loadingLabel={t('common.saving')}
            onPress={() => {
              move(entry, false);
            }}
          />
        )}
        {!enabled || onRemove === undefined ? null : (
          <RemoveAsk
            question={t('care.med.remove.confirm', { name: entry.name })}
            control={{ testID: 'med-remove', confirmTestID: 'med-remove-confirm', onRemove: () => onRemove(entry.id) }}
          />
        )}
      </View>
    );
  };

  const listed = medications.filter((entry) => entry.retiredOn === null);
  const retired = medications.filter((entry) => entry.retiredOn !== null);
  const set = (change: Partial<Draft>): void => {
    setDraft((current) => (current === null ? null : { ...current, ...change }));
  };

  return (
    <View style={styles.list}>
      {formOnly ? null : (
        <>
          {medications.length === 0 ? <Text style={[styles.body, { color: color.text }]}>{t('care.med.list.none')}</Text> : null}
          {listed.map(row)}
          {retired.length === 0 ? null : (
            <Text accessibilityRole="header" style={[styles.strong, { color: color.text }]}>
              {t('care.med.retired.title')}
            </Text>
          )}
          {retired.map(row)}
        </>
      )}
      {problem === null ? null : (
        <Notice {...(problem === 'full' ? { testID: 'med-full' } : {})} tone="danger" title={t(PROBLEM_KEY.get(problem) ?? 'moment.error', { max: settings.medications.listMax })} />
      )}
      {!enabled ? null : draft === null ? (
        formOnly ? null : <Button
          testID="med-add"
          label={t('care.med.add')}
          onPress={() => {
            open({ id: randomUUID(), name: '', doseText: '', month: '', year: '', isNew: true });
          }}
        />
      ) : (
        <View style={[styles.card, { backgroundColor: color.surface, borderColor: color.border }]}>
          <TextField
            testID="med-name"
            label={t('care.med.name')}
            value={draft.name}
            maxLength={settings.medications.nameMax}
            onChangeText={(name) => {
              set({ name });
            }}
            {...(invalid.name ? { error: t('care.med.name.error') } : {})}
          />
          <TextField
            testID="med-dose-text"
            label={t('care.med.dose_text')}
            value={draft.doseText}
            maxLength={settings.medications.doseTextMax}
            onChangeText={(doseText) => {
              set({ doseText });
            }}
          />
          <TextField
            testID="med-since-month"
            label={t('care.med.since.month')}
            value={draft.month}
            keyboardType="number-pad"
            maxLength={2}
            onChangeText={(month) => {
              set({ month });
            }}
            {...(invalid.since ? { error: t('care.med.since.error') } : {})}
          />
          <TextField
            testID="med-since-year"
            label={t('care.med.since.year')}
            value={draft.year}
            keyboardType="number-pad"
            maxLength={4}
            onChangeText={(year) => {
              set({ year });
            }}
          />
          {draft.isNew ? null : <Text style={[styles.sub, { color: color.textMuted }]}>{t('care.med.changed')}</Text>}
          <Button testID="med-save" label={t('common.save')} loading={busy === 'form'} loadingLabel={t('common.saving')} onPress={save} />
          <Button
            variant="secondary"
            label={t('common.cancel')}
            disabled={busy === 'form'}
            onPress={() => {
              setDraft(null);
              setProblem(null);
            }}
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: space[3] },
  card: { gap: space[2], padding: space[3], borderRadius: radius.card, borderWidth: 1 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  strong: { fontFamily: fonts.bodyBold, fontSize: type.body, lineHeight: 24 },
  sub: { fontFamily: fonts.body, fontSize: type.label, lineHeight: 20 },
});
