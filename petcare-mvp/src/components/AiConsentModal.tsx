import React from 'react';
import { Modal, View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Typography } from './Typography';
import { Button } from './Button';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';

interface Props {
  visible: boolean;
  onAllow: () => void;
  onDecline: () => void;
}

/** Says what the AI features send to Google Gemini and asks for permission before anything is sent. */
export const AiConsentModal: React.FC<Props> = ({ visible, onAllow, onDecline }) => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const line = (icon: React.ComponentProps<typeof Ionicons>['name'], key: Parameters<typeof t>[0]) => (
    <View style={styles.line}>
      <Ionicons name={icon} size={18} color={colors.primary[500]} style={{ marginTop: 2 }} />
      <Typography style={{ color: colors.text, marginLeft: 10, flex: 1, lineHeight: 21 }}>{t(key)}</Typography>
    </View>
  );
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onDecline}>
      <Pressable style={styles.backdrop} onPress={onDecline} accessibilityLabel={t('aiConsentDecline')} />
      <View style={[styles.sheet, { backgroundColor: colors.card }]}>
        <ScrollView contentContainerStyle={{ paddingBottom: 8 }}>
          <Ionicons name="sparkles-outline" size={28} color={colors.primary[500]} />
          <Typography variant="heading" style={{ color: colors.text, fontSize: 20, marginTop: 8 }} accessibilityRole="header">
            {t('aiConsentTitle')}
          </Typography>
          <Typography style={{ color: colors.text, marginTop: 8, lineHeight: 21 }}>{t('aiConsentIntro')}</Typography>
          {line('list-outline', 'aiConsentWhat')}
          {line('eye-outline', 'aiConsentGoogle')}
          {line('person-outline', 'aiConsentWho')}
          {line('settings-outline', 'aiConsentRevoke')}
        </ScrollView>
        <Button title={t('aiConsentAllow')} onPress={onAllow} style={{ marginTop: 12 }} accessibilityLabel={t('aiConsentAllow')} />
        <Button title={t('aiConsentDecline')} variant="secondary" onPress={onDecline} style={{ marginTop: 10 }} accessibilityLabel={t('aiConsentDecline')} />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { padding: 20, paddingBottom: 32, borderTopLeftRadius: 22, borderTopRightRadius: 22, maxHeight: '85%' },
  line: { flexDirection: 'row', alignItems: 'flex-start', marginTop: 12 },
});
