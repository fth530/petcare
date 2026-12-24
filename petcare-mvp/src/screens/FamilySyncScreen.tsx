import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Alert, Share } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { formatLocalizedDate } from '../utils/dateUtils';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { useHouseholdStore, MemberRole } from '../store/householdStore';
import {
  isCloudSyncConfigured,
  generateInviteCode,
} from '../services/CloudSyncService';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { TextInput } from '../components/TextInput';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { clearSyncBase } from '../services/HouseholdSync';
import { runHouseholdSync } from '../services/HouseholdSnapshot';
import type { TranslationKey } from '../i18n/translations';
import { fill } from '../i18n/translate';
import { useIsPro } from '../hooks/useProSync';

type Props = NativeStackScreenProps<RootStackParamList, 'FamilySync'>;

const ROLES: { value: MemberRole; label: TranslationKey }[] = [
  { value: 'owner', label: 'famRoleOwner' },
  { value: 'family', label: 'famRoleFamily' },
  { value: 'sitter', label: 'famRoleSitter' },
];
const roleLabel = (role: string): TranslationKey | null => ROLES.find((r) => r.value === role)?.label ?? null;

const QUICK_LOG: { label: TranslationKey; action: TranslationKey }[] = [
  { label: 'famQuickFed', action: 'famActFed' },
  { label: 'famQuickWater', action: 'famActWater' },
  { label: 'famQuickWalk', action: 'famActWalk' },
  { label: 'famQuickMeds', action: 'famActMeds' },
];

export const FamilySyncScreen: React.FC<Props> = ({ navigation }) => {
  const isPro = useIsPro();
  const pets = usePetStore((s) => s.pets);

  const householdCode = useHouseholdStore((s) => s.householdCode);
  const householdName = useHouseholdStore((s) => s.householdName);
  const memberName = useHouseholdStore((s) => s.memberName);
  const members = useHouseholdStore((s) => s.members);
  const activityFeed = useHouseholdStore((s) => s.activityFeed);
  const lastSyncedAt = useHouseholdStore((s) => s.lastSyncedAt);
  const createHousehold = useHouseholdStore((s) => s.createHousehold);
  const joinHousehold = useHouseholdStore((s) => s.joinHousehold);
  const leaveHousehold = useHouseholdStore((s) => s.leaveHousehold);
  const addActivity = useHouseholdStore((s) => s.addActivity);

  const { colors } = useTheme();
  const { t, language } = useTranslation();

  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [nameInput, setNameInput] = useState('');
  const [householdInput, setHouseholdInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [role, setRole] = useState<MemberRole>('family');
  const [syncing, setSyncing] = useState(false);

  const cloudReady = isCloudSyncConfigured();

  const handleCreate = () => {
    // Starting a family home is Pro; joining one with a code stays free.
    if (!isPro) { navigation.navigate('Pro', { reason: 'family' }); return; }
    if (!nameInput.trim()) {
      Alert.alert(t('errorTitle'), t('famEnterName'));
      return;
    }
    const code = generateInviteCode();
    createHousehold(householdInput.trim() || t('famDefaultName'), nameInput.trim(), code);
    setNameInput('');
    setHouseholdInput('');
  };

  const handleJoin = () => {
    if (!nameInput.trim() || !codeInput.trim()) {
      Alert.alert(t('errorTitle'), t('famEnterNameCode'));
      return;
    }
    joinHousehold(codeInput.trim(), nameInput.trim(), role);
    setNameInput('');
    setCodeInput('');
  };

  const handleShareInvite = async () => {
    if (!householdCode) return;
    try {
      await Share.share({
        message: fill(t('famInviteMsg'), { name: householdName ?? '', code: householdCode }),
      });
    } catch {
      // ignore cancel
    }
  };

  /** Pulls, merges with local data and (optionally) pushes; then applies the merged result here. */
  const runSync = (push: boolean) => runHouseholdSync(push);

  const syncErrorMessage = (e: unknown, fallback: string) => {
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'NOT_A_MEMBER') return t('famNotMember');
    if (msg === 'SYNC_CONFLICT') return t('famConflict');
    return fallback;
  };

  const handlePush = async () => {
    if (!householdCode) return;
    if (!cloudReady) {
      Alert.alert(t('famSyncTitle'), t('famNotSetUp'));
      return;
    }
    setSyncing(true);
    try {
      await runSync(true);
      Alert.alert(t('famSyncTitle'), t('famSynced'));
    } catch (e) {
      Alert.alert(t('errorTitle'), syncErrorMessage(e, t('famPushFailed')));
    } finally {
      setSyncing(false);
    }
  };

  const handlePull = async () => {
    if (!householdCode) return;
    if (!cloudReady) {
      Alert.alert(t('famSyncTitle'), t('famNotSetUp'));
      return;
    }
    setSyncing(true);
    try {
      const { remoteFound } = await runSync(false);
      Alert.alert(t('famSyncTitle'), remoteFound ? t('famPulled') : t('famNoSnapshot'));
    } catch (e) {
      Alert.alert(t('errorTitle'), syncErrorMessage(e, t('famPullFailed')));
    } finally {
      setSyncing(false);
    }
  };

  const handleLeave = () => {
    Alert.alert(t('famLeaveTitle'), t('famLeaveMsg'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('confirm'),
        style: 'destructive',
        onPress: () => {
          if (householdCode) clearSyncBase(householdCode).catch(() => {});
          leaveHousehold();
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Cloud Status Banner */}
      <View
        style={[
          styles.statusBanner,
          {
            backgroundColor: cloudReady ? `${colors.success}18` : colors.primary[100],
            borderColor: cloudReady ? colors.success : colors.primary[500],
          },
        ]}
      >
        <Ionicons
          name={cloudReady ? 'cloud-done-outline' : 'cloud-offline-outline'}
          size={20}
          color={cloudReady ? colors.success : colors.primary[500]}
        />
        <Typography
          style={{
            marginLeft: 8,
            flex: 1,
            fontSize: 13,
            color: cloudReady ? colors.success : colors.primary[700],
          }}
        >
          {cloudReady ? t('familyCloudOn') : t('familyNeedsCloud')}
        </Typography>
      </View>

      {!householdCode && !cloudReady ? null : !householdCode ? (
        <Card>
          <View style={styles.tabRow}>
            <Pressable
              onPress={() => setMode('create')}
              style={[
                styles.tabBtn,
                {
                  borderColor: mode === 'create' ? colors.primary[500] : colors.border,
                  backgroundColor: mode === 'create' ? colors.primary[100] : colors.background,
                },
              ]}
              accessibilityRole="button"
            >
              <Typography style={{ color: mode === 'create' ? colors.primary[700] : colors.subtext, fontWeight: '600' }}>
                {t('createHousehold')}
              </Typography>
            </Pressable>
            <Pressable
              onPress={() => setMode('join')}
              style={[
                styles.tabBtn,
                {
                  borderColor: mode === 'join' ? colors.primary[500] : colors.border,
                  backgroundColor: mode === 'join' ? colors.primary[100] : colors.background,
                },
              ]}
              accessibilityRole="button"
            >
              <Typography style={{ color: mode === 'join' ? colors.primary[700] : colors.subtext, fontWeight: '600' }}>
                {t('joinWithCode')}
              </Typography>
            </Pressable>
          </View>

          <TextInput
            label={`${t('yourName')} *`}
            value={nameInput}
            onChangeText={setNameInput}
            placeholder={t('phYourName')}
          />

          {mode === 'create' ? (
            <>
              <TextInput
                label={t('householdName')}
                value={householdInput}
                onChangeText={setHouseholdInput}
                placeholder={t('phHousehold')}
              />
              <Button title={isPro ? t('createHousehold') : `${t('createHousehold')} · PRO`} onPress={handleCreate} />
              <Typography variant="caption" style={{ color: colors.subtext, marginTop: 8 }}>{t('famJoinFree')}</Typography>
            </>
          ) : (
            <>
              <TextInput
                label={`${t('inviteCode')} *`}
                value={codeInput}
                onChangeText={setCodeInput}
                placeholder="PET-XXXXXX"
                autoCapitalize="characters"
              />
              <Typography variant="caption" style={{ color: colors.subtext, marginBottom: 8 }}>
                {t('famYourRole')}
              </Typography>
              <View style={styles.roleRow}>
                {ROLES.map((r) => (
                  <Pressable
                    key={r.value}
                    onPress={() => setRole(r.value)}
                    style={[
                      styles.roleChip,
                      {
                        borderColor: role === r.value ? colors.primary[500] : colors.border,
                        backgroundColor: role === r.value ? colors.primary[100] : colors.background,
                      },
                    ]}
                    accessibilityRole="button"
                  >
                    <Typography style={{ fontSize: 12, color: role === r.value ? colors.primary[700] : colors.subtext }}>
                      {t(r.label)}
                    </Typography>
                  </Pressable>
                ))}
              </View>
              <Button title={t('famJoinBtn')} onPress={handleJoin} />
            </>
          )}
        </Card>
      ) : (
        <>
          {/* Active Household Card */}
          <Card>
            <View style={styles.hhHeader}>
              <View style={{ flex: 1 }}>
                <Typography variant="heading" style={{ fontSize: 20, color: colors.text }}>
                  {householdName}
                </Typography>
                <Typography variant="caption" style={{ color: colors.subtext, marginTop: 2 }}>
                  {fill(t('famSignedInAs'), { name: memberName ?? '' })}
                </Typography>
              </View>
              <Pressable
                onPress={handleShareInvite}
                style={[styles.codeBadge, { backgroundColor: colors.primary[100], borderColor: colors.primary[500] }]}
                accessibilityRole="button"
                accessibilityLabel={t('famShareCodeA11y')}
              >
                <Typography style={{ color: colors.primary[700], fontWeight: '800', fontSize: 13 }}>
                  {householdCode}
                </Typography>
                <Ionicons name="share-outline" size={14} color={colors.primary[700]} style={{ marginLeft: 6 }} />
              </Pressable>
            </View>

            {lastSyncedAt && (
              <Typography variant="caption" style={{ color: colors.subtext, marginBottom: 12 }}>
                {formatLocalizedDate(lastSyncedAt, 'dd MMM yyyy, HH:mm', language)}
              </Typography>
            )}

            <View style={styles.syncRow}>
              <Button
                title={syncing ? '...' : t('pushToCloud')}
                onPress={handlePush}
                disabled={syncing}
                style={styles.syncBtn}
                accessibilityLabel={t('pushToCloud')}
              />
              <View style={{ width: 10 }} />
              <Button
                title={syncing ? '...' : t('pullUpdates')}
                variant="secondary"
                onPress={handlePull}
                disabled={syncing}
                style={styles.syncBtn}
                accessibilityLabel={t('pullUpdates')}
              />
            </View>
          </Card>

          {/* Quick Care Log for Family / Sitter */}
          <Card>
            <Typography variant="heading" style={{ fontSize: 16, color: colors.text, marginBottom: 10 }}>
              {t('quickCheckIn')}
            </Typography>
            <View style={styles.quickLogRow}>
              {QUICK_LOG.map((q) => (
                <Pressable
                  key={q.label}
                  onPress={() => addActivity(t(q.action), pets[0]?.name)}
                  style={[styles.quickChip, { borderColor: colors.border, backgroundColor: colors.background }]}
                  accessibilityRole="button"
                >
                  <Typography style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>
                    {t(q.label)}
                  </Typography>
                </Pressable>
              ))}
            </View>
          </Card>

          {/* Members */}
          <Card>
            <Typography variant="heading" style={{ fontSize: 16, color: colors.text, marginBottom: 10 }}>
              {t('members')} ({members.length})
            </Typography>
            {members.map((m) => (
              <View key={m.id} style={[styles.memberRow, { borderBottomColor: colors.border }]}>
                <Ionicons name="person-circle-outline" size={24} color={colors.primary[500]} />
                <Typography style={{ color: colors.text, fontWeight: '600', marginLeft: 8, flex: 1 }}>
                  {m.name}
                </Typography>
                <Typography variant="caption" style={{ color: colors.subtext }}>
                  {roleLabel(m.role) ? t(roleLabel(m.role) as TranslationKey) : m.role}
                </Typography>
              </View>
            ))}
          </Card>

          {/* Shared Activity Feed */}
          <Card>
            <Typography variant="heading" style={{ fontSize: 16, color: colors.text, marginBottom: 10 }}>
              {t('sharedActivityFeed')}
            </Typography>
            {activityFeed.length === 0 ? (
              <Typography variant="caption" style={{ color: colors.subtext }}>
                {t('famNoActivity')}
              </Typography>
            ) : (
              activityFeed.slice(0, 15).map((item) => (
                <View key={item.id} style={[styles.feedRow, { borderBottomColor: colors.border }]}>
                  <Typography style={{ color: colors.text, fontSize: 13 }}>
                    <Typography style={{ fontWeight: '700', color: colors.primary[500] }}>
                      {item.memberName}
                    </Typography>{' '}
                    {item.action}
                    {item.petName ? ` (${item.petName})` : ''}
                  </Typography>
                  <Typography variant="caption" style={{ color: colors.subtext, fontSize: 11, marginTop: 2 }}>
                    {formatLocalizedDate(item.timestamp, 'dd MMM, HH:mm', language)}
                  </Typography>
                </View>
              ))
            )}
          </Card>

          <Button title={t('leaveHousehold')} variant="danger" onPress={handleLeave} />
        </>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 36 },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: styling.borderRadius,
    borderWidth: 1,
    marginBottom: 16,
  },
  tabRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  tabBtn: { flex: 1, paddingVertical: 10, borderRadius: styling.borderRadius, borderWidth: 1, alignItems: 'center' },
  roleRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  roleChip: { flex: 1, paddingVertical: 8, borderRadius: 20, borderWidth: 1, alignItems: 'center' },
  hhHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, gap: 10 },
  codeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  syncRow: { flexDirection: 'row' },
  syncBtn: { flex: 1, paddingVertical: 12 },
  quickLogRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 20, borderWidth: 1 },
  memberRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1 },
  feedRow: { paddingVertical: 8, borderBottomWidth: 1 },
});
