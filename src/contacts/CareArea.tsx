// The care record's part of a shared record, for someone who accompanies: writing a difficult moment and filling the
// daily sheet (each with the consent to write, asked once) and urgent help for the person. Rendered under
// `SharedProvider`, so the settings are the owner's.
import { ChevronRight } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

import { useModule } from '../condition/ConditionProvider';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { controlHeight, fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { DaySheetForm } from './DaySheetForm';
import { MomentForm } from './MomentForm';
import { RecordUrgentHelp } from './RecordUrgentHelp';
import type { SharedRecord } from './sharedRecord';
import { WritingConsent } from './WritingConsent';

export function CareArea({
  grantId,
  record,
  checkOwn,
  onChanged,
  recordShown,
  onOpenChange,
}: {
  grantId: string;
  record: SharedRecord;
  /** The writer's own red-flag check, from outside the owner's pack. */
  checkOwn: (text: string) => boolean;
  /** Something was written or agreed: the record is read again. */
  onChanged: () => void;
  /** False after a read that failed: only a moment being written stays, with nothing of the record around it. */
  recordShown: boolean;
  /** Whether the consent or the form is open, so the screen knows there are words of the writer's to keep. */
  onOpenChange: (open: boolean) => void;
}): React.JSX.Element | null {
  const { t } = useI18n();
  const { color } = useTheme();
  const settings = useModule('carelog');
  const [step, setStep] = useState<'idle' | 'consent' | 'form' | 'dailyConsent' | 'sheet'>('idle');
  const [urgent, setUrgent] = useState(false);
  // Only a moment being written is the writer's own words. The sheet form shows the record, so it goes with it.
  const open = step === 'consent' || step === 'form';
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
      {/* A grant from before the daily sheet: the person shares it, when they choose, from their own contacts. */}
      {recordShown && record.careDays === null ? (
        <Text testID="shared-daily-ask" style={[styles.body, { color: color.textMuted }]}>
          {t('care.sheet.ask', { name: record.sharedName })}
        </Text>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: controlHeight, borderTopWidth: 1, borderBottomWidth: 1 },
  rowLabel: { flex: 1, flexShrink: 1 },
});
