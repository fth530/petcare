import React from 'react';
import { View, StyleSheet, ScrollView, Switch, Pressable, Alert, Linking } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { useOnboardingStore } from '../store/onboardingStore';
import { useSettingsStore } from '../store/settingsStore';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation, Language } from '../i18n';
import { exportPetsAsJSON, importPetsFromJSON } from '../services/ExportService';
import { mergeSnapshots } from '../services/SyncMerge';
import {
  requestNotificationPermission,
  scheduleVaccineReminders,
  scheduleDailyFeedingReminder,
  cancelDailyFeedingReminder,
  cancelRemindersByPrefix,
  cancelAllReminders,
  scheduleBirthdayReminders,
  scheduleMedicationReminders,
} from '../services/NotificationService';
import { useIsPro } from '../hooks/useProSync';
import { useAiConsent } from '../hooks/useAiConsent';
import { useAccountStore, useSignedInAccount } from '../store/accountStore';
import { fill } from '../i18n/translate';
import { privacyPolicyUrl, supportUrl } from '../config/legal';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

const APP_VERSION = '1.0.0';

const LANG_LABELS: Record<Language, string> = {
  en: '🇬🇧 English',
  tr: '🇹🇷 Türkçe',
  de: '🇩🇪 Deutsch',
  es: '🇪🇸 Español',
  'pt-BR': '🇧🇷 Português',
  fr: '🇫🇷 Français',
  ja: '🇯🇵 日本語',
  it: '🇮🇹 Italiano',
  ko: '🇰🇷 한국어',
  nl: '🇳🇱 Nederlands',
  'zh-CN': '🇨🇳 简体中文',
  ar: '🇸🇦 العربية',
  pl: '🇵🇱 Polski',
  ru: '🇷🇺 Русский',
};

export const SettingsScreen: React.FC<Props> = ({ navigation }) => {
  const pets = usePetStore((s) => s.pets);
  const { colors, isDark, toggleTheme } = useTheme();
  const { t, language, setLanguage, upper } = useTranslation();
  const privacyUrl = privacyPolicyUrl(language);
  const helpUrl = supportUrl();
  const isPro = useIsPro();
  const signedIn = useSignedInAccount();
  const { withConsent, modal: consentModal, consented: aiConsented } = useAiConsent();
  const setAiConsent = useSettingsStore((s) => s.setAiConsent);
  const accountRowVisible = useAccountStore((s) => s.providers.length > 0) || !!signedIn;
  const resetOnboarding = useOnboardingStore((s) => s.resetOnboarding);

  const notifsEnabled = useSettingsStore((s) => s.notifsEnabled);
  const feedingEnabled = useSettingsStore((s) => s.feedingEnabled);
  const vaccineEnabled = useSettingsStore((s) => s.vaccineEnabled);
  const birthdayEnabled = useSettingsStore((s) => s.birthdayEnabled);
  const medicationEnabled = useSettingsStore((s) => s.medicationEnabled);
  const setNotifsEnabled = useSettingsStore((s) => s.setNotifsEnabled);
  const setFeedingEnabled = useSettingsStore((s) => s.setFeedingEnabled);
  const setVaccineEnabled = useSettingsStore((s) => s.setVaccineEnabled);
  const setBirthdayEnabled = useSettingsStore((s) => s.setBirthdayEnabled);
  const setMedicationEnabled = useSettingsStore((s) => s.setMedicationEnabled);
  const resetNotificationSettings = useSettingsStore((s) => s.resetNotificationSettings);

  const toggleNotifs = async (val: boolean) => {
    if (val) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        Alert.alert(t('permissionNeeded'), t('enableNotificationsMsg'));
        return;
      }
    }
    setNotifsEnabled(val);
    if (!val) {
      resetNotificationSettings();
      await cancelAllReminders();
    }
  };

  const toggleFeeding = async (val: boolean) => {
    setFeedingEnabled(val);
    if (val) {
      await scheduleDailyFeedingReminder(8, 0, language);
      Alert.alert(t('notifScheduled'), t('feedingReminderSetMsg'));
    } else {
      await cancelDailyFeedingReminder();
    }
  };

  const toggleVaccine = async (val: boolean) => {
    setVaccineEnabled(val);
    if (val) {
      await scheduleVaccineReminders(pets, language);
      Alert.alert(t('notifScheduled'), t('vaccineRemindersMsg'));
    } else {
      await cancelRemindersByPrefix('vaccine-');
    }
  };

  const toggleBirthday = async (val: boolean) => {
    setBirthdayEnabled(val);
    if (val) {
      await scheduleBirthdayReminders(pets, language);
      Alert.alert(t('notifScheduled'), t('birthdayRemindersMsg'));
    } else {
      await cancelRemindersByPrefix('birthday-');
    }
  };

  const toggleMedication = async (val: boolean) => {
    setMedicationEnabled(val);
    if (val) {
      await scheduleMedicationReminders(pets, language);
      Alert.alert(t('notifScheduled'), t('medicationRemindersMsg'));
    } else {
      await cancelRemindersByPrefix('med-');
    }
  };

  const handleExport = async () => {
    try {
      const st = usePetStore.getState();
      await exportPetsAsJSON({
        pets: st.pets, insurancePolicies: st.insurancePolicies ?? [], savedVetClinics: st.savedVetClinics ?? [], supplies: st.supplies ?? [],
      });
      Alert.alert(t('exportData'), t('exportSuccess'));
    } catch {
      Alert.alert(t('errorTitle'), t('exportError'));
    }
  };

  const handleImport = async () => {
    const file = await importPetsFromJSON();
    if (file === 'cancelled') return;
    if (!file || file.pets.length === 0) {
      Alert.alert(t('errorTitle'), t('importNotBackup'));
      return;
    }
    const apply = (mode: 'merge' | 'replace') => {
      const st = usePetStore.getState();
      const local = { pets: st.pets, insurancePolicies: st.insurancePolicies ?? [], savedVetClinics: st.savedVetClinics ?? [], supplies: st.supplies ?? [] };
      usePetStore.setState(mode === 'replace' ? file : mergeSnapshots(null, local, file));
      Alert.alert(t('importData'), t('importSuccess'));
    };
    if (pets.length === 0) { apply('replace'); return; }
    Alert.alert(t('importData'), fill(t('importChoiceMsg'), { n: file.pets.length }), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('importMerge'), onPress: () => apply('merge') },
      { text: t('importReplace'), style: 'destructive', onPress: () => apply('replace') },
    ]);
  };

  const handleClearData = () => {
    Alert.alert(t('clearData'), t('clearDataConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => usePetStore.setState({ pets: [], insurancePolicies: [], savedVetClinics: [], supplies: [] }),
      },
    ]);
  };

  const handleResetApp = () => {
    Alert.alert(t('resetApp'), t('resetAppConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: () => {
          usePetStore.setState({ pets: [], insurancePolicies: [], savedVetClinics: [], supplies: [] });
          resetNotificationSettings();
          resetOnboarding();
        },
      },
    ]);
  };

  const Row = ({ icon, label, children }: { icon: string; label: string; children: React.ReactNode }) => (
    <View style={[styles.row, { borderBottomColor: colors.border }]}>
      <View style={styles.rowLeft}>
        <View style={[styles.rowIcon, { backgroundColor: colors.primary[100] }]}>
          <Ionicons name={icon as any} size={18} color={colors.primary[700]} />
        </View>
        <Typography style={{ color: colors.text }}>{label}</Typography>
      </View>
      {children}
    </View>
  );

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      {/* Appearance */}
      {/* Plan */}
      <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]}>{upper(t('proPlanRow'))}</Typography>
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <Pressable
          onPress={() => navigation.navigate('Pro')}
          style={[styles.row, { borderBottomWidth: 0 }]}
          accessibilityRole="button"
          accessibilityLabel={t('proPlanRow')}
        >
          <View style={styles.rowLeft}>
            <Ionicons name={isPro ? 'star' : 'star-outline'} size={20} color={colors.primary[500]} style={{ marginRight: 12 }} />
            <Typography style={{ color: colors.text }}>{isPro ? t('proActiveTitle') : t('proFreePlan')}</Typography>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {!isPro ? <Typography style={{ color: colors.primary[700], fontWeight: '700', marginRight: 4 }}>{t('proBuy')}</Typography> : null}
            <Ionicons name="chevron-forward" size={20} color={colors.subtext} />
          </View>
        </Pressable>
      </Card>

      <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]}>{upper(t('appearance'))}</Typography>
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <Row icon="moon-outline" label={t('darkMode')}>
          <Switch value={isDark} onValueChange={toggleTheme} trackColor={{ true: colors.primary[500] }} />
        </Row>
      </Card>

      {/* Language */}
      <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]}>{upper(t('language'))}</Typography>
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.langRow}>
          {(Object.entries(LANG_LABELS) as [typeof language, string][]).map(([lang, label]) => (
            <Pressable key={lang} onPress={() => setLanguage(lang)}
              style={[styles.langBtn, { borderColor: language === lang ? colors.primary[500] : colors.border, backgroundColor: language === lang ? colors.primary[100] : colors.background }]}
              accessibilityRole="button">
              <Typography style={{ color: language === lang ? colors.primary[700] : colors.subtext, fontWeight: language === lang ? '600' : '400', fontSize: 13 }}>
                {label}
              </Typography>
            </Pressable>
          ))}
        </View>
      </Card>

      {/* Notifications */}
      <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]}>{upper(t('notifications'))}</Typography>
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <Row icon="notifications-outline" label={t('enableNotifs')}>
          <Switch value={notifsEnabled} onValueChange={toggleNotifs} trackColor={{ true: colors.primary[500] }} />
        </Row>
        {notifsEnabled && (
          <>
            <Row icon="restaurant-outline" label={t('feedingReminder')}>
              <Switch value={feedingEnabled} onValueChange={toggleFeeding} trackColor={{ true: colors.primary[500] }} />
            </Row>
            <Row icon="medical-outline" label={t('vaccineReminder')}>
              <Switch value={vaccineEnabled} onValueChange={toggleVaccine} trackColor={{ true: colors.primary[500] }} />
            </Row>
            <Row icon="medkit-outline" label={t('medicationReminder')}>
              <Switch value={medicationEnabled} onValueChange={toggleMedication} trackColor={{ true: colors.primary[500] }} />
            </Row>
            <Row icon="gift-outline" label={t('birthdayNotif')}>
              <Switch value={birthdayEnabled} onValueChange={toggleBirthday} trackColor={{ true: colors.primary[500] }} />
            </Row>
          </>
        )}
      </Card>

      {/* Account & backup: only once sign-in works on this phone, or while signed in */}
      {accountRowVisible ? (
        <>
          <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]}>{upper(t('accTitle'))}</Typography>
          <Card style={[styles.card, { backgroundColor: colors.card }]}>
            <Pressable
              onPress={() => navigation.navigate('Account')}
              style={[styles.row, { borderBottomWidth: 0 }]}
              accessibilityRole="button"
              accessibilityLabel={t('accTitle')}
            >
              <View style={[styles.rowLeft, { flex: 1 }]}>
                <Ionicons name={signedIn ? 'cloud-done-outline' : 'cloud-upload-outline'} size={20} color={colors.primary[500]} style={{ marginRight: 12 }} />
                <Typography style={{ color: colors.text, flex: 1 }} numberOfLines={1}>
                  {signedIn ? (signedIn.email ?? t('accSignedInShort')) : t('accSignInRow')}
                </Typography>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.subtext} />
            </Pressable>
          </Card>
        </>
      ) : null}

      {/* AI data permission */}
      <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]}>{upper(t('aiAdvice'))}</Typography>
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <Row icon="sparkles-outline" label={t('aiConsentRow')}>
          <Switch
            value={aiConsented}
            onValueChange={(on) => { if (on) withConsent(() => {}); else setAiConsent(null); }}
            trackColor={{ true: colors.primary[500] }}
            accessibilityLabel={t('aiConsentRow')}
          />
        </Row>
        <Typography variant="caption" style={{ color: colors.subtext, marginTop: 8 }}>{t('aiConsentRowHint')}</Typography>
      </Card>
      {consentModal}

      {/* Family & Cloud Sync */}
      <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]}>
        {upper(t('familySync'))}
      </Typography>
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <Pressable
          onPress={() => navigation.navigate('FamilySync')}
          style={[styles.row, { borderBottomWidth: 0 }]}
          accessibilityRole="button"
          accessibilityLabel={t('familySync')}
        >
          <View style={styles.rowLeft}>
            <Ionicons name="people-outline" size={20} color={colors.primary[500]} style={{ marginRight: 12 }} />
            <Typography style={{ color: colors.text }}>{t('familySync')}</Typography>
          </View>
          <Ionicons name="chevron-forward" size={20} color={colors.subtext} />
        </Pressable>
      </Card>

      {/* Data & Backup */}
      <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]}>{upper(t('dataBackup'))}</Typography>
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <Button title={t('exportData')} variant="secondary" onPress={handleExport} style={styles.dataBtn} accessibilityLabel={t('exportData')} />
        <View style={{ height: 12 }} />
        <Button title={t('importData')} variant="secondary" onPress={handleImport} style={styles.dataBtn} accessibilityLabel={t('importData')} />
        <View style={{ height: 12 }} />
        <Button title={t('clearData')} variant="danger" onPress={handleClearData} style={styles.dataBtn} accessibilityLabel={t('clearData')} />
        <View style={{ height: 12 }} />
        <Button title={t('resetApp')} variant="danger" onPress={handleResetApp} style={styles.dataBtn} accessibilityLabel={t('resetApp')} />
      </Card>

      {/* About: shown once the policy and support pages are live */}
      {privacyUrl || helpUrl ? (
        <>
          <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]}>{upper(t('aboutSection'))}</Typography>
          <Card style={[styles.card, { backgroundColor: colors.card }]}>
            {privacyUrl ? (
              <Pressable onPress={() => Linking.openURL(privacyUrl).catch(() => {})} accessibilityRole="link" accessibilityLabel={t('proPrivacy')}>
                <Row icon="shield-checkmark-outline" label={t('proPrivacy')}>
                  <Ionicons name="open-outline" size={18} color={colors.subtext} />
                </Row>
              </Pressable>
            ) : null}
            {helpUrl ? (
              <Pressable onPress={() => Linking.openURL(helpUrl).catch(() => {})} accessibilityRole="link" accessibilityLabel={t('supportRow')}>
                <Row icon="help-circle-outline" label={t('supportRow')}>
                  <Ionicons name="open-outline" size={18} color={colors.subtext} />
                </Row>
              </Pressable>
            ) : null}
          </Card>
        </>
      ) : null}

      {/* App info */}
      <Typography variant="caption" style={{ color: colors.subtext, textAlign: 'center', marginTop: 8, marginBottom: 32 }}>
        {fill(t('appVersion'), { v: APP_VERSION })}
      </Typography>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  sectionLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2, marginBottom: 8, marginLeft: 4 },
  rowIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  card: { marginBottom: 24, padding: 0, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  rowLeft: { flexDirection: 'row', alignItems: 'center' },
  langRow: { flexDirection: 'row', flexWrap: 'wrap', padding: 10, gap: 8 },
  langBtn: { width: '47%', paddingVertical: 10, borderRadius: styling.borderRadius, borderWidth: 1, alignItems: 'center' },
  dataBtn: { marginHorizontal: 16, marginVertical: 8 },
});
