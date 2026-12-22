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
  CloudHouseholdSnapshot,
} from '../services/CloudSyncService';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { TextInput } from '../components/TextInput';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { clearSyncBase, syncHousehold } from '../services/HouseholdSync';

type Props = NativeStackScreenProps<RootStackParamList, 'FamilySync'>;

const ROLES: { value: MemberRole; label: string }[] = [
  { value: 'owner', label: 'Owner' },
  { value: 'family', label: 'Family' },
  { value: 'sitter', label: 'Pet Sitter' },
];

export const FamilySyncScreen: React.FC<Props> = () => {
  const pets = usePetStore((s) => s.pets);
  const insurancePolicies = usePetStore((s) => s.insurancePolicies ?? []);
  const savedVetClinics = usePetStore((s) => s.savedVetClinics ?? []);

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
  const setLastSyncedAt = useHouseholdStore((s) => s.setLastSyncedAt);
  const applyRemoteHousehold = useHouseholdStore((s) => s.applyRemoteHousehold);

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
    if (!nameInput.trim()) {
      Alert.alert(t('errorTitle'), 'Please enter your name.');
      return;
    }
    const code = generateInviteCode();
    createHousehold(householdInput.trim() || 'My Pet Family', nameInput.trim(), code);
    setNameInput('');
    setHouseholdInput('');
  };

  const handleJoin = () => {
    if (!nameInput.trim() || !codeInput.trim()) {
      Alert.alert(t('errorTitle'), 'Please enter your name and invite code.');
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
        message: `Join our PetCare household "${householdName}" with invite code: ${householdCode}`,
      });
    } catch {
      // ignore cancel
    }
  };

  /** Pulls, merges with local data and (optionally) pushes; then applies the merged result here. */
  const runSync = async (push: boolean) => {
    const code = householdCode as string;
    const local: CloudHouseholdSnapshot = {
      version: 1,
      updatedAt: new Date().toISOString(),
      householdName,
      pets,
      insurancePolicies,
      savedVetClinics,
      members,
      activityFeed,
    };
    const result = await syncHousehold(code, local, { push });
    if (result.remoteFound) {
      const m = result.merged;
      usePetStore.setState({
        pets: m.pets ?? [],
        insurancePolicies: m.insurancePolicies ?? [],
        savedVetClinics: m.savedVetClinics ?? [],
      });
      applyRemoteHousehold({ householdName: m.householdName, members: m.members, activityFeed: m.activityFeed });
    }
    setLastSyncedAt(result.merged.updatedAt);
    return result;
  };

  const syncErrorMessage = (e: unknown, fallback: string) => {
    const msg = e instanceof Error ? e.message : '';
    if (msg === 'NOT_A_MEMBER') return 'This invite code belongs to a household you have not joined.';
    if (msg === 'SYNC_CONFLICT') return 'Someone else is syncing right now. Please try again in a moment.';
    return fallback;
  };

  const handlePush = async () => {
    if (!householdCode) return;
    if (!cloudReady) {
      Alert.alert(
        'Cloud Sync Setup',
        'Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env (and run supabase/schema.sql) to enable live cloud sync.'
      );
      return;
    }
    setSyncing(true);
    try {
      await runSync(true);
      Alert.alert('Cloud Sync', 'Household synced. Changes from every family member were combined.');
    } catch (e) {
      Alert.alert(t('errorTitle'), syncErrorMessage(e, 'Cloud upload failed. Please check your connection.'));
    } finally {
      setSyncing(false);
    }
  };

  const handlePull = async () => {
    if (!householdCode) return;
    if (!cloudReady) {
      Alert.alert(
        'Cloud Sync Setup',
        'Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY in .env to pull shared household updates.'
      );
      return;
    }
    setSyncing(true);
    try {
      const { remoteFound } = await runSync(false);
      Alert.alert(
        'Cloud Sync',
        remoteFound ? 'Latest household data downloaded and combined with yours.' : 'No cloud snapshot found for this invite code yet.'
      );
    } catch (e) {
      Alert.alert(t('errorTitle'), syncErrorMessage(e, 'Could not fetch cloud data. Please try again.'));
    } finally {
      setSyncing(false);
    }
  };

  const handleLeave = () => {
    Alert.alert('Leave Household', 'Disconnect from this household?', [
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
          {cloudReady
            ? 'Supabase Cloud Sync connected'
            : 'Local Household Mode · Configure Supabase in .env for live multi-device sync.'}
        </Typography>
      </View>

      {!householdCode ? (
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
            placeholder="e.g., Alex"
          />

          {mode === 'create' ? (
            <>
              <TextInput
                label={t('householdName')}
                value={householdInput}
                onChangeText={setHouseholdInput}
                placeholder="e.g., Smith Pet Family"
              />
              <Button title={t('createHousehold')} onPress={handleCreate} />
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
                Your Role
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
                      {r.label}
                    </Typography>
                  </Pressable>
                ))}
              </View>
              <Button title="Join Household" onPress={handleJoin} />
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
                  Signed in as {memberName}
                </Typography>
              </View>
              <Pressable
                onPress={handleShareInvite}
                style={[styles.codeBadge, { backgroundColor: colors.primary[100], borderColor: colors.primary[500] }]}
                accessibilityRole="button"
                accessibilityLabel="Share household invite code"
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
              {[
                { label: '🍖 Fed', action: 'fed the pets' },
                { label: '💧 Water', action: 'refilled fresh water' },
                { label: '🚶 Walked', action: 'completed a walk' },
                { label: '💊 Meds', action: 'gave scheduled medication' },
              ].map((q) => (
                <Pressable
                  key={q.label}
                  onPress={() => addActivity(q.action, pets[0]?.name)}
                  style={[styles.quickChip, { borderColor: colors.border, backgroundColor: colors.background }]}
                  accessibilityRole="button"
                >
                  <Typography style={{ color: colors.text, fontSize: 13, fontWeight: '600' }}>
                    {q.label}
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
                <Typography variant="caption" style={{ color: colors.subtext, textTransform: 'capitalize' }}>
                  {m.role}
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
                No activity logged yet.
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
