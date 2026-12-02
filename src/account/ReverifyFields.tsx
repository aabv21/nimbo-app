// The delete screen's confirm-it's-you fields, under its checkbox; the dock's danger button submits them.
import { StyleSheet, Text, View } from 'react-native';

import { useI18n } from '../i18n';
import { TextField } from '../ui/TextField';
import { TextLink } from '../ui/TextLink';
import { fonts, space, type } from '../ui/theme';
import { useTheme } from '../ui/themeContext';
import { useAnnouncement } from '../ui/useAnnouncement';
import { VERIFY_CODE_LENGTH } from './useReverify';
import type { useReverify } from './useReverify';

function clock(seconds: number): string {
  return `${String(Math.floor(seconds / 60))}:${String(seconds % 60).padStart(2, '0')}`;
}

export function ReverifyFields({
  form,
  email,
  disabled,
}: {
  form: ReturnType<typeof useReverify>;
  email: string;
  disabled: boolean;
}): React.JSX.Element {
  const { t } = useI18n();
  const { color } = useTheme();
  const error = form.error === undefined ? {} : { error: t(form.error) };
  // The line that appears once a code went out is spoken; the resend countdown, which ticks each second, is not.
  const sentLine = form.mode === 'code' && form.sent ? t('delete.verify.code_body', { email }) : null;
  useAnnouncement(sentLine);

  return (
    <View style={styles.group}>
      <Text accessibilityRole="header" style={[styles.heading, { color: color.text }]}>
        {t('delete.verify.title')}
      </Text>
      {form.mode === 'password' ? (
        <>
          <Text style={[styles.body, { color: color.text }]}>{t('delete.verify.password_body')}</Text>
          <TextField
            testID="delete-verify-password"
            label={t('auth.signIn.password')}
            value={form.password}
            onChangeText={form.setPassword}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="current-password"
            textContentType="password"
            editable={!disabled}
            {...error}
          />
          <TextLink testID="delete-verify-use-code" label={t('delete.verify.use_code')} disabled={disabled} onPress={form.useCode} />
        </>
      ) : (
        <>
          {/* Only a code that went out is promised; before that (or after a failed send) the line offers one. */}
          <Text accessibilityLiveRegion="polite" style={[styles.body, { color: color.text }]}>
            {sentLine ?? t('delete.verify.code_unsent', { email })}
          </Text>
          <TextField
            testID="delete-verify-code"
            label={t('auth.confirm.code')}
            value={form.code}
            onChangeText={(text) => {
              form.setCode(text.replace(/\D/g, '').slice(0, VERIFY_CODE_LENGTH));
            }}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={VERIFY_CODE_LENGTH}
            editable={!disabled}
            {...error}
          />
          <TextLink
            testID="delete-verify-resend"
            label={form.cooldown > 0 ? t('auth.confirm.resendIn', { time: clock(form.cooldown) }) : t('auth.confirm.resend')}
            disabled={disabled || form.cooldown > 0}
            onPress={form.resend}
          />
          <TextLink testID="delete-verify-use-password" label={t('delete.verify.use_password')} disabled={disabled} onPress={form.usePassword} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: space[2] },
  heading: { fontFamily: fonts.display, fontSize: type.title, lineHeight: 28 },
  body: { fontFamily: fonts.body, fontSize: type.body, lineHeight: 24 },
});
