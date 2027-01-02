// The care record's part of a shared record, for someone who accompanies: what they can write, each with the consent
// asked once, the summary of what the record holds, and urgent help. Under `SharedProvider`: the settings are the owner's.
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { careSummary } from '../care';
import { MedicationList } from '../care/MedicationList';
import { SummaryPage } from '../care/SummaryPage';
import type { CareLogSettings } from '../condition';
import { useModule } from '../condition/ConditionProvider';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { controlHeight, fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { saveSharedCareMedication } from './contactsRepository';
import { DayMedications } from './DayMedications';
import { DaySheetForm } from './DaySheetForm';
import { MomentForm } from './MomentForm';
import { RecordUrgentHelp } from './RecordUrgentHelp';
import type { SharedCareDay, SharedCareDose, SharedCareMedication, SharedMoment, SharedRecord } from './sharedRecord';
import { WritingConsent } from './WritingConsent';

export function CareArea({
  grantId,
  record,
  checkOwn,
  onChanged,
  recordShown,
  onOpenChange,
  onSwap,
}: {
  grantId: string;
  record: SharedRecord;
  /** The writer's own red-flag check, from outside the owner's pack. */
  checkOwn: (text: string) => boolean;
  /** Something was written or agreed: the record is read again. */
  onChanged: () => void;
  /** False after a read that failed: only a moment or a new list entry being written stays, with nothing of the record around it. */
  recordShown: boolean;
  /** Whether the consent, the moment form or a new list entry is open, so the screen knows there are words of the writer's to keep. */
  onOpenChange: (open: boolean) => void;
  /** The day's medications and their list took each other's place: the screen goes back to its top, where either starts. */
  onSwap: () => void;
}): React.JSX.Element | null {
  const { t } = useI18n();
  const { color } = useTheme();
  const settings = useModule('carelog');
  const [step, setStep] = useState<'idle' | 'consent' | 'form' | 'dailyConsent' | 'sheet' | 'medsConsent' | 'meds' | 'list' | 'summary'>('idle');
  const [urgent, setUrgent] = useState(false);
  /** A new list entry is being typed. */
  const [typing, setTyping] = useState(false);
  // Only a moment or a new list entry being written is the writer's own words. The sheet form, the day's medications and
  // an entry being edited show the record, so they go with it.
  const open = step === 'consent' || step === 'form' || (step === 'list' && typing);
  useEffect(() => {
    onOpenChange(open);
  }, [open, onOpenChange]);
  // The owner does not follow the care record: none of this is theirs to offer.
  if (settings === null) return null;

  return (
    <>
      {!recordShown ? null : urgent ? (
        <RecordUrgentHelp signs={settings.recordSigns} sharedName={record.sharedName} />
      ) : (
        <Pressable
          testID="shared-urgent"
          accessibilityRole="button"
          onPress={() => {
            setUrgent(true);
          }}
          style={[styles.row, { borderColor: color.border }]}
        >
          <Text style={[styles.body, styles.rowLabel, { color: color.text }]}>{t('shared.urgent.open', { name: record.sharedName })}</Text>
          <ChevronRight size={20} color={color.textMuted} />
        </Pressable>
      )}
      {record.writing === 'no' ? null : step === 'consent' ? (
        <WritingConsent
          grantId={grantId}
          sharedName={record.sharedName}
          onDone={(accepted) => {
            setStep(accepted ? 'form' : 'idle');
            if (accepted) onChanged();
          }}
        />
      ) : step === 'form' ? (
        <MomentForm
          grantId={grantId}
          today={record.today}
          settings={settings}
          checkOwn={checkOwn}
          onSigns={() => {
            setUrgent(true);
          }}
          onDone={(saved) => {
            setStep('idle');
            if (saved) onChanged();
          }}
        />
      ) : !recordShown || step !== 'idle' ? null : (
        <Button
          testID="shared-write"
          label={t('shared.write')}
          onPress={() => {
            setStep(record.writing === 'consent' ? 'consent' : 'form');
          }}
        />
      )}
      {!recordShown || record.careDays === null || record.dailyWriting === 'no' ? null : step === 'dailyConsent' ? (
        <WritingConsent
          grantId={grantId}
          sharedName={record.sharedName}
          onDone={(accepted) => {
            setStep(accepted ? 'sheet' : 'idle');
            if (accepted) onChanged();
          }}
        />
      ) : step === 'sheet' ? (
        <DaySheetForm
          grantId={grantId}
          today={record.today}
          days={record.careDays}
          settings={settings}
          onHeadBlow={() => {
            setUrgent(true);
          }}
          onStale={onChanged}
          onDone={(changed) => {
            setStep('idle');
            if (changed) onChanged();
          }}
        />
      ) : step !== 'idle' ? null : (
        <Button
          testID="shared-sheet"
          variant="secondary"
          label={t('care.sheet.open')}
          onPress={() => {
            setStep(record.dailyWriting === 'consent' ? 'dailyConsent' : 'sheet');
          }}
        />
      )}
      {record.careMedications === null || record.careDoses === null || record.dailyWriting === 'no' ? null : step === 'list' ? (
        <>
          {/* One place in the tree whether or not the record is shown, so a new entry being typed outlives a failed read. */}
          <MedicationList
            testID="shared-list"
            medications={record.careMedications}
            settings={settings}
            today={record.today}
            formOnly={!recordShown}
            onTyping={setTyping}
            edit={{
              checkText: (text: string): void => {
                checkOwn(text);
              },
              onSave: async (entry) => {
                const result = await saveSharedCareMedication(grantId, entry);
                if (!result.ok) {
                  // A save the server would not take can come from a list that shows what the record no longer holds.
                  if (result.kind !== 'network') onChanged();
                  return result.kind === 'network' ? 'offline' : 'failed';
                }
                if (result.value === 'saved') onChanged();
                return result.value;
              },
            }}
          />
          {!recordShown ? null : (
            <Button
              testID="med-list-close"
              variant="secondary"
              label={t('care.med.list.done')}
              onPress={() => {
                setStep('meds');
                onSwap();
              }}
            />
          )}
        </>
      ) : !recordShown ? null : step === 'medsConsent' ? (
        <WritingConsent
          grantId={grantId}
          sharedName={record.sharedName}
          onDone={(accepted) => {
            setStep(accepted ? 'meds' : 'idle');
            if (accepted) onChanged();
          }}
        />
      ) : step === 'meds' ? (
        <DayMedications
          grantId={grantId}
          today={record.today}
          medications={record.careMedications}
          doses={record.careDoses}
          settings={settings}
          onChanged={onChanged}
          onOpenList={() => {
            setStep('list');
            onSwap();
          }}
          onDone={() => {
            setStep('idle');
          }}
        />
      ) : step !== 'idle' ? null : (
        <Button
          testID="shared-meds"
          variant="secondary"
          label={t('care.med.open')}
          onPress={() => {
            setStep(record.dailyWriting === 'consent' ? 'medsConsent' : 'meds');
          }}
        />
      )}
      {/* For anyone whose grant covers the daily part, a viewer included: counted from the record in memory. */}
      {!recordShown || record.moments === null || record.careDays === null || record.careMedications === null || record.careDoses === null ? null : step === 'summary' ? (
        <RecordSummary
          title={t('care.summary.title.named', { name: record.sharedName })}
          today={record.today}
          moments={record.moments}
          days={record.careDays}
          medications={record.careMedications}
          doses={record.careDoses}
          settings={settings}
          onClose={() => {
            setStep('idle');
          }}
        />
      ) : step !== 'idle' ? null : (
        <Button
          testID="shared-summary"
          variant="secondary"
          label={t('care.summary.open')}
          onPress={() => {
            setStep('summary');
          }}
        />
      )}
      {/* A grant from before the daily sheet: the person shares it, when they choose, from their own contacts. */}
      {recordShown && record.careDays === null ? (
        <Text testID="shared-daily-ask" style={[styles.body, { color: color.textMuted }]}>
          {t('care.sheet.ask', { name: record.sharedName })}
        </Text>
      ) : null}
    </>
  );
}

/** The summary of a shared record: the page and a way back, with nothing to share, save or print. */
function RecordSummary({
  title,
  today,
  moments,
  days,
  medications,
  doses,
  settings,
  onClose,
}: {
  title: string;
  /** The owner's calendar day. */
  today: string;
  moments: readonly SharedMoment[];
  days: readonly SharedCareDay[];
  medications: readonly SharedCareMedication[];
  doses: readonly SharedCareDose[];
  settings: CareLogSettings;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const [period, setPeriod] = useState(settings.summary.periods[0] ?? settings.windowDays);
  return (
    <>
      <SummaryPage testID="shared-summary-page" summary={careSummary({ moments, days, medications, doses }, settings, { today, days: period })} settings={settings} title={title} onPeriod={setPeriod} />
      <Button testID="summary-close" variant="secondary" label={t('care.summary.close')} onPress={onClose} />
    </>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: controlHeight, borderTopWidth: 1, borderBottomWidth: 1 },
  rowLabel: { flex: 1, flexShrink: 1 },
});
