import React, { useCallback, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Alert, Linking, Platform, ActivityIndicator } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { fill } from '../i18n/translate';
import { useAccountStore, useSignedInAccount } from '../store/accountStore';
import { usePetStore } from '../store/petStore';
import { useIsPro } from '../hooks/useProSync';
import { refreshAccountAndBackup } from '../hooks/useAccountBackup';
import { deleteAccount, signInWith, signOut } from '../services/AccountService';
import type { AccountProvider } from '../services/SupabaseClient';
import { formatLocalizedDate } from '../utils/dateUtils';

type Props = NativeStackScreenProps<RootStackParamList, 'Account'>;

const SUBSCRIPTIONS_URL = Platform.OS === 'android'
  ? 'https://play.google.com/store/account/subscriptions'
  : 'https://apps.apple.com/account/subscriptions';

type AppleModule = typeof import('expo-apple-authentication');
function appleModule(): AppleModule | null {
  if (Platform.OS !== 'ios') return null;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { return require('expo-apple-authentication') as AppleModule; } catch { return null; }
}

export const AccountScreen: React.FC<Props> = ({ navigation }) => {
  const { colors, isDark } = useTheme();
  const { t, language } = useTranslation();
  const account = useSignedInAccount();
  const providers = useAccountStore((s) => s.providers);
  const lastBackup = useAccountStore((s) => s.lastBackupAt);
  const syncing = useAccountStore((s) => s.syncing);
  const pending = useAccountStore((s) => s.pendingChoice);
  const backupFailed = useAccountStore((s) => s.backupFailed);
  const isPro = useIsPro();
  const [busy, setBusy] = useState<AccountProvider | 'out' | 'delete' | null>(null);

  const handleSignIn = useCallback(async (provider: AccountProvider) => {
    setBusy(provider);
    try {
      const outcome = await signInWith(provider);
      if (outcome.status === 'failed') Alert.alert(t('errorTitle'), t('accSignInFailed'));
      if (outcome.status === 'signedIn') await refreshAccountAndBackup();
    } finally {
      setBusy(null);
    }
  }, [t]);

  const choose = useCallback((choice: 'merge' | 'useAccount' | 'usePhone') => {
    const run = () => { refreshAccountAndBackup(choice).catch(() => {}); };
    if (choice === 'merge') { run(); return; }
    Alert.alert(
      choice === 'useAccount' ? t('accUseAccount') : t('accUsePhone'),
      choice === 'useAccount' ? t('accUseAccountWarn') : t('accUsePhoneWarn'),
      [{ text: t('cancel'), style: 'cancel' }, { text: t('accReplace'), style: 'destructive', onPress: run }],
    );
  }, [t]);

  const handleSignOut = useCallback(() => {
    const out = async (clearPhone: boolean) => {
      setBusy('out');
      try {
        await signOut();
        if (clearPhone) usePetStore.setState({ pets: [], insurancePolicies: [], savedVetClinics: [], supplies: [] });
        await refreshAccountAndBackup();
      } finally {
        setBusy(null);
      }
    };
    Alert.alert(t('accSignOut'), t('accSignOutMsg'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('accSignOutKeep'), onPress: () => { out(false); } },
      { text: t('accSignOutClear'), style: 'destructive', onPress: () => { out(true); } },
    ]);
  }, [t]);

  const handleDelete = useCallback(() => {
    Alert.alert(t('accDelete'), `${t('accDeleteMsg')}${isPro ? `\n\n${t('accDeleteSubscription')}` : ''}`, [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('accDeleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          setBusy('delete');
          try {
            await deleteAccount();
            await refreshAccountAndBackup();
            Alert.alert(t('accDeleted'), t('accDeletedMsg'));
          } catch {
            Alert.alert(t('errorTitle'), t('accDeleteFailed'));
          } finally {
            setBusy(null);
          }
        },
      },
    ]);
  }, [t, isPro]);

  const apple = appleModule();
  const providerName = account?.provider === 'apple' ? 'Apple' : account?.provider === 'google' ? 'Google' : '';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={[styles.hero, { backgroundColor: colors.primary[100] }]}>
        <Ionicons name="cloud-done-outline" size={34} color={colors.primary[500]} />
        <Typography variant="heading" style={{ color: colors.text, fontSize: 22, marginTop: 8 }} accessibilityRole="header">
          {t('accTitle')}
        </Typography>
        <Typography style={{ color: colors.subtext, textAlign: 'center', marginTop: 4 }}>
          {account ? fill(t('accSignedInAs'), { who: account.email ?? providerName }) : t('accIntro')}
        </Typography>
      </View>

      {!account ? (
        <>
          <Card style={styles.card}>
            <View style={styles.feature}>
              <Ionicons name="document-text-outline" size={20} color={colors.success} />
              <Typography style={{ color: colors.text, marginLeft: 10, flex: 1 }}>{t('accFeatRecords')}</Typography>
            </View>
            <View style={styles.feature}>
              <Ionicons name="phone-portrait-outline" size={20} color={colors.success} />
              <Typography style={{ color: colors.text, marginLeft: 10, flex: 1 }}>{t('accFeatNewPhone')}</Typography>
            </View>
            <View style={styles.feature}>
              <Ionicons name="images-outline" size={20} color={colors.primary[500]} />
              <Typography style={{ color: colors.text, marginLeft: 10, flex: 1 }}>{t('accFeatPhotos')}</Typography>
            </View>
          </Card>

          {providers.length === 0 ? (
            <Card style={styles.card}>
              <Typography style={{ color: colors.subtext }}>{t('accNotReady')}</Typography>
            </Card>
          ) : (
            <View style={{ gap: 12, marginBottom: 12 }}>
              {providers.includes('apple') ? (
                apple ? (
                  <apple.AppleAuthenticationButton
                    buttonType={apple.AppleAuthenticationButtonType.CONTINUE}
                    buttonStyle={isDark ? apple.AppleAuthenticationButtonStyle.WHITE : apple.AppleAuthenticationButtonStyle.BLACK}
                    cornerRadius={14}
                    style={{ height: 50, opacity: busy ? 0.5 : 1 }}
                    onPress={() => { if (!busy) handleSignIn('apple'); }}
                  />
                ) : (
                  <Pressable
                    onPress={() => handleSignIn('apple')}
                    disabled={!!busy}
                    style={[styles.providerBtn, { backgroundColor: isDark ? '#FFFFFF' : '#000000' }]}
                    accessibilityRole="button"
                    accessibilityLabel={t('accContinueApple')}
                  >
                    <Ionicons name="logo-apple" size={20} color={isDark ? '#000000' : '#FFFFFF'} />
                    <Typography style={{ color: isDark ? '#000000' : '#FFFFFF', fontWeight: '600', marginLeft: 8 }}>{t('accContinueApple')}</Typography>
                  </Pressable>
                )
              ) : null}
              {providers.includes('google') ? (
                <Pressable
                  onPress={() => handleSignIn('google')}
                  disabled={!!busy}
                  style={[styles.providerBtn, { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={t('accContinueGoogle')}
                >
                  <Ionicons name="logo-google" size={19} color={colors.text} />
                  <Typography style={{ color: colors.text, fontWeight: '600', marginLeft: 8 }}>{t('accContinueGoogle')}</Typography>
                </Pressable>
              ) : null}
              {busy ? <ActivityIndicator color={colors.primary[500]} /> : null}
            </View>
          )}
          <Typography variant="caption" style={{ color: colors.subtext, marginTop: 4 }}>{t('accOptional')}</Typography>
          <Typography variant="caption" style={{ color: colors.subtext, marginTop: 8 }}>{t('accWhereStored')}</Typography>
        </>
      ) : (
        <>
          {pending ? (
            <Card style={[styles.card, { borderWidth: 1, borderColor: colors.warning }]}>
              <Typography style={{ color: colors.text, fontWeight: '700' }}>{t('accChoiceTitle')}</Typography>
              <Typography style={{ color: colors.subtext, marginTop: 6 }}>
                {fill(t('accChoicePhone'), { names: pending.phonePets.join(', ') || '—' })}
              </Typography>
              <Typography style={{ color: colors.subtext, marginTop: 2 }}>
                {fill(t('accChoiceAccount'), { names: pending.accountPets.join(', ') || '—' })}
              </Typography>
              <Button title={t('accMerge')} onPress={() => choose('merge')} style={{ marginTop: 12 }} />
              <Typography variant="caption" style={{ color: colors.subtext, marginTop: 6 }}>{t('accMergeHint')}</Typography>
              <Button title={t('accUseAccount')} variant="secondary" onPress={() => choose('useAccount')} style={{ marginTop: 10 }} />
              <Button title={t('accUsePhone')} variant="secondary" onPress={() => choose('usePhone')} style={{ marginTop: 10 }} />
            </Card>
          ) : null}

          <Card style={styles.card}>
            <View style={styles.feature}>
              <Ionicons name={backupFailed ? 'cloud-offline-outline' : 'cloud-done-outline'} size={20} color={backupFailed ? colors.warning : colors.success} />
              <Typography style={{ color: colors.text, marginLeft: 10, flex: 1 }}>
                {syncing ? t('accBackingUp')
                  : backupFailed ? t('accBackupFailed')
                  : lastBackup ? fill(t('accLastBackup'), { when: formatLocalizedDate(lastBackup, 'MMM d, HH:mm', language) })
                  : t('accNoBackupYet')}
              </Typography>
            </View>
            <Button
              title={t('accBackupNow')}
              variant="secondary"
              disabled={syncing || !!pending}
              onPress={() => { refreshAccountAndBackup().catch(() => {}); }}
              style={{ marginTop: 6 }}
            />
            {isPro ? (
              <View style={[styles.feature, { marginTop: 12 }]}>
                <Ionicons name="images-outline" size={20} color={colors.success} />
                <Typography style={{ color: colors.text, marginLeft: 10, flex: 1 }}>{t('accPhotosOn')}</Typography>
              </View>
            ) : (
              <Pressable
                onPress={() => navigation.navigate('Pro', { reason: 'photos' })}
                style={[styles.feature, { marginTop: 12 }]}
                accessibilityRole="button"
                accessibilityLabel={t('accPhotosPro')}
              >
                <Ionicons name="images-outline" size={20} color={colors.subtext} />
                <Typography style={{ color: colors.subtext, marginLeft: 10, flex: 1 }}>{t('accPhotosPro')}</Typography>
                <Typography style={{ color: colors.primary[700], fontWeight: '700' }}>PRO</Typography>
              </Pressable>
            )}
          </Card>

          <Typography variant="caption" style={{ color: colors.subtext, marginBottom: 12 }}>{t('accFamilyNote')}</Typography>

          <Button title={t('accSignOut')} variant="secondary" onPress={handleSignOut} disabled={!!busy} />
          {isPro ? (
            <Button
              title={t('accManageSubscription')}
              variant="secondary"
              onPress={() => { Linking.openURL(SUBSCRIPTIONS_URL).catch(() => {}); }}
              style={{ marginTop: 10 }}
            />
          ) : null}
          <Button title={t('accDelete')} variant="danger" onPress={handleDelete} disabled={!!busy} style={{ marginTop: 10 }} />
          {account.provider === 'apple' ? (
            <Typography variant="caption" style={{ color: colors.subtext, marginTop: 10 }}>{t('accAppleRevoke')}</Typography>
          ) : null}
          {busy ? <ActivityIndicator style={{ marginTop: 12 }} color={colors.primary[500]} /> : null}
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 40 },
  hero: { alignItems: 'center', padding: 20, borderRadius: 20, marginBottom: 14 },
  card: { marginBottom: 12 },
  feature: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  providerBtn: { height: 50, borderRadius: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
});
