import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  Modal,
  Alert,
  Linking,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { differenceInDays, parseISO } from 'date-fns';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { InsurancePolicy } from '../types/PetCare';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { TextInput } from '../components/TextInput';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { formatLocalizedDate } from '../utils/dateUtils';
import { parseDecimal } from '../utils/numbers';
import { fill } from '../i18n/translate';

type Props = NativeStackScreenProps<RootStackParamList, 'Insurance'>;

/** Amounts in the user's number format; the currency is whatever they pay in, so no symbol. */
function money(n: number, digits: number): string {
  return n.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

const isValidIsoDate = (v: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v).getTime());

const todayStr = () => new Date().toISOString().split('T')[0];

export const InsuranceScreen: React.FC<Props> = () => {
  const pets = usePetStore((s) => s.pets);
  const policies = usePetStore((s) => s.insurancePolicies ?? []);
  const addPolicy = usePetStore((s) => s.addInsurancePolicy);
  const updatePolicy = usePetStore((s) => s.updateInsurancePolicy);
  const deletePolicy = usePetStore((s) => s.deleteInsurancePolicy);
  const { colors } = useTheme();
  const { t, language } = useTranslation();

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [petId, setPetId] = useState<string | undefined>(pets[0]?.id);
  const [provider, setProvider] = useState('');
  const [policyNumber, setPolicyNumber] = useState('');
  const [monthlyPremium, setMonthlyPremium] = useState('');
  const [coverageLimit, setCoverageLimit] = useState('');
  const [deductible, setDeductible] = useState('');
  const [startDate, setStartDate] = useState(todayStr());
  const [renewalDate, setRenewalDate] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');
  const [notes, setNotes] = useState('');

  const summary = useMemo(() => {
    const monthlyTotal = policies.reduce((sum, p) => sum + p.monthlyPremium, 0);
    return {
      count: policies.length,
      monthlyTotal,
      yearlyTotal: monthlyTotal * 12,
    };
  }, [policies]);

  const resetForm = useCallback(() => {
    setEditingId(null);
    setPetId(pets[0]?.id);
    setProvider('');
    setPolicyNumber('');
    setMonthlyPremium('');
    setCoverageLimit('');
    setDeductible('');
    setStartDate(todayStr());
    setRenewalDate('');
    setEmergencyPhone('');
    setNotes('');
  }, [pets]);

  const openAddModal = useCallback(() => {
    resetForm();
    setModalVisible(true);
  }, [resetForm]);

  const openEditModal = useCallback((pol: InsurancePolicy) => {
    setEditingId(pol.id);
    setPetId(pol.petId);
    setProvider(pol.provider);
    setPolicyNumber(pol.policyNumber);
    setMonthlyPremium(String(pol.monthlyPremium));
    setCoverageLimit(pol.coverageLimit ? String(pol.coverageLimit) : '');
    setDeductible(pol.deductible ? String(pol.deductible) : '');
    setStartDate(pol.startDate.split('T')[0]);
    setRenewalDate(pol.renewalDate ? pol.renewalDate.split('T')[0] : '');
    setEmergencyPhone(pol.emergencyPhone ?? '');
    setNotes(pol.notes ?? '');
    setModalVisible(true);
  }, []);

  const handleSave = useCallback(() => {
    const trimmedProvider = provider.trim();
    const trimmedNumber = policyNumber.trim();
    const premium = parseDecimal(monthlyPremium);

    if (!trimmedProvider || !trimmedNumber) {
      Alert.alert(t('errorTitle'), t('insRequired'));
      return;
    }
    if (isNaN(premium) || premium < 0) {
      Alert.alert(t('invalidAmount'), t('invalidAmountMsg'));
      return;
    }
    if (!isValidIsoDate(startDate)) {
      Alert.alert(t('invalidDate'), t('invalidDateMsg'));
      return;
    }
    if (renewalDate && !isValidIsoDate(renewalDate)) {
      Alert.alert(t('invalidDate'), t('invalidDateMsg'));
      return;
    }

    const parsedCoverage = coverageLimit ? parseDecimal(coverageLimit) : undefined;
    const parsedDeductible = deductible ? parseDecimal(deductible) : undefined;

    const payload: Omit<InsurancePolicy, 'id'> = {
      petId,
      provider: trimmedProvider,
      policyNumber: trimmedNumber,
      monthlyPremium: premium,
      coverageLimit: parsedCoverage && !isNaN(parsedCoverage) ? parsedCoverage : undefined,
      deductible: parsedDeductible && !isNaN(parsedDeductible) ? parsedDeductible : undefined,
      startDate: new Date(startDate).toISOString(),
      renewalDate: renewalDate ? new Date(renewalDate).toISOString() : undefined,
      emergencyPhone: emergencyPhone.trim() || undefined,
      notes: notes.trim() || undefined,
    };

    if (editingId) {
      updatePolicy(editingId, payload);
    } else {
      addPolicy(payload);
    }

    setModalVisible(false);
    resetForm();
  }, [
    provider,
    policyNumber,
    monthlyPremium,
    startDate,
    renewalDate,
    coverageLimit,
    deductible,
    petId,
    emergencyPhone,
    notes,
    editingId,
    addPolicy,
    updatePolicy,
    resetForm,
    t,
  ]);

  const handleDelete = useCallback(
    (pol: InsurancePolicy) => {
      Alert.alert(t('delete'), `${pol.provider} (#${pol.policyNumber})?`, [
        { text: t('cancel'), style: 'cancel' },
        { text: t('delete'), style: 'destructive', onPress: () => deletePolicy(pol.id) },
      ]);
    },
    [deletePolicy, t]
  );

  const getRenewalStatus = (pol: InsurancePolicy) => {
    if (!pol.renewalDate) return { label: t('insActive'), color: colors.success };
    const days = differenceInDays(parseISO(pol.renewalDate), new Date());
    if (days < 0) return { label: t('insExpired'), color: colors.error };
    if (days <= 30) return { label: fill(t('insDaysShort'), { n: days }), color: colors.warning };
    return { label: t('insActive'), color: colors.success };
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Summary */}
      <View style={styles.statsRow}>
        <Card style={styles.statCard}>
          <Typography style={{ fontSize: 20, fontWeight: 'bold', color: colors.primary[500] }}>
            {summary.count}
          </Typography>
          <Typography variant="caption" style={{ color: colors.subtext, textAlign: 'center' }}>
            {t('insurance')}
          </Typography>
        </Card>
        <Card style={styles.statCard}>
          <Typography style={{ fontSize: 20, fontWeight: 'bold', color: colors.accent[500] }}>
            {money(summary.monthlyTotal, 0)}
          </Typography>
          <Typography variant="caption" style={{ color: colors.subtext, textAlign: 'center' }}>
            {t('insMonthlyTotal')}
          </Typography>
        </Card>
        <Card style={styles.statCard}>
          <Typography style={{ fontSize: 20, fontWeight: 'bold', color: colors.success }}>
            {money(summary.yearlyTotal, 0)}
          </Typography>
          <Typography variant="caption" style={{ color: colors.subtext, textAlign: 'center' }}>
            {t('insYearlyTotal')}
          </Typography>
        </Card>
      </View>

      <Button
        title={`+ ${t('insAddTitle')}`}
        onPress={openAddModal}
        style={styles.addBtn}
        accessibilityLabel={t('insAddTitle')}
      />

      {policies.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="shield-checkmark-outline" size={48} color={colors.neutral[300]} />
          <Typography variant="caption" style={{ color: colors.subtext, marginTop: 12, textAlign: 'center' }}>
            {t('insuranceDesc')}
          </Typography>
        </Card>
      ) : (
        policies.map((pol) => {
          const pet = pets.find((p) => p.id === pol.petId);
          const status = getRenewalStatus(pol);
          return (
            <Card key={pol.id} style={styles.policyCard}>
              <View style={styles.policyHeader}>
                <View style={[styles.shieldIcon, { backgroundColor: colors.primary[100] }]}>
                  <Ionicons name="shield-checkmark-outline" size={22} color={colors.primary[500]} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.titleRow}>
                    <Typography style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>
                      {pol.provider}
                    </Typography>
                    <View style={[styles.badge, { backgroundColor: `${status.color}22` }]}>
                      <Typography style={{ fontSize: 11, fontWeight: '700', color: status.color }}>
                        {status.label}
                      </Typography>
                    </View>
                  </View>
                  <Typography variant="caption" style={{ color: colors.subtext }}>
                    #{pol.policyNumber}
                    {pet ? ` · 🐾 ${pet.name}` : ''}
                  </Typography>
                </View>
                <View style={styles.iconActions}>
                  <Pressable
                    onPress={() => openEditModal(pol)}
                    style={styles.iconBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('edit')} ${pol.provider}`}
                  >
                    <Ionicons name="create-outline" size={18} color={colors.subtext} />
                  </Pressable>
                  <Pressable
                    onPress={() => handleDelete(pol)}
                    style={styles.iconBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('delete')} ${pol.provider}`}
                  >
                    <Ionicons name="trash-outline" size={18} color={colors.error} />
                  </Pressable>
                </View>
              </View>

              <View style={[styles.metaRow, { borderTopColor: colors.border }]}>
                <View style={styles.metaItem}>
                  <Typography variant="caption" style={{ color: colors.subtext }}>
                    {t('insPremium')}
                  </Typography>
                  <Typography style={{ color: colors.text, fontWeight: '600' }}>
                    {money(pol.monthlyPremium, 2)}
                  </Typography>
                </View>
                <View style={styles.metaItem}>
                  <Typography variant="caption" style={{ color: colors.subtext }}>
                    {t('insCoverageShort')}
                  </Typography>
                  <Typography style={{ color: colors.text, fontWeight: '600' }}>
                    {pol.coverageLimit ? money(pol.coverageLimit, 0) : '—'}
                  </Typography>
                </View>
                <View style={styles.metaItem}>
                  <Typography variant="caption" style={{ color: colors.subtext }}>
                    {t('insRenewalShort')}
                  </Typography>
                  <Typography style={{ color: colors.text, fontWeight: '600' }}>
                    {pol.renewalDate ? formatLocalizedDate(pol.renewalDate, 'dd MMM yy', language) : '—'}
                  </Typography>
                </View>
              </View>

              {pol.notes ? (
                <Typography variant="caption" style={{ color: colors.subtext, fontStyle: 'italic', marginTop: 8 }}>
                  {pol.notes}
                </Typography>
              ) : null}

              {pol.emergencyPhone ? (
                <Pressable
                  onPress={() => Linking.openURL(`tel:${pol.emergencyPhone}`).catch(() => {})}
                  style={[styles.callBar, { backgroundColor: `${colors.success}18` }]}
                  accessibilityRole="button"
                  accessibilityLabel={fill(t('insCallA11y'), { name: pol.provider })}
                >
                  <Ionicons name="call-outline" size={16} color={colors.success} />
                  <Typography style={{ color: colors.success, fontWeight: '600', marginLeft: 6 }}>
                    {pol.emergencyPhone}
                  </Typography>
                </Pressable>
              ) : null}
            </Card>
          );
        })
      )}

      {/* Add / Edit Policy Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.overlay}>
          <ScrollView style={[styles.modal, { backgroundColor: colors.card }]} keyboardShouldPersistTaps="handled">
            <Typography variant="heading" style={{ color: colors.text, marginBottom: 16 }}>
              {editingId ? t('insEditTitle') : t('insAddTitle')}
            </Typography>

            {pets.length > 0 && (
              <>
                <Typography variant="caption" style={[styles.label, { color: colors.subtext }]}>
                  {t('petName')}
                </Typography>
                <View style={styles.petChips}>
                  {pets.map((p) => {
                    const selected = petId === p.id;
                    return (
                      <Pressable
                        key={p.id}
                        onPress={() => setPetId(p.id)}
                        style={[
                          styles.petChip,
                          {
                            borderColor: selected ? colors.primary[500] : colors.border,
                            backgroundColor: selected ? colors.primary[100] : colors.background,
                          },
                        ]}
                        accessibilityRole="button"
                      >
                        <Typography
                          style={{
                            fontSize: 13,
                            color: selected ? colors.primary[700] : colors.subtext,
                            fontWeight: selected ? '600' : '400',
                          }}
                        >
                          {p.name}
                        </Typography>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            )}

            <TextInput
              label={`${t('insProvider')} *`}
              value={provider}
              onChangeText={setProvider}
              placeholder={t('phInsProvider')}
            />
            <TextInput
              label={`${t('insPolicyNo')} *`}
              value={policyNumber}
              onChangeText={setPolicyNumber}
              placeholder={fill(t('phEg'), { x: 'POL-123456' })}
              autoCapitalize="characters"
            />
            <TextInput
              label={`${t('insPremium')} *`}
              value={monthlyPremium}
              onChangeText={setMonthlyPremium}
              keyboardType="decimal-pad"
              placeholder="45.00"
            />
            <TextInput
              label={t('insCoverage')}
              value={coverageLimit}
              onChangeText={setCoverageLimit}
              keyboardType="numeric"
              placeholder="10000"
            />
            <TextInput
              label={t('insDeductible')}
              value={deductible}
              onChangeText={setDeductible}
              keyboardType="numeric"
              placeholder="250"
            />
            <TextInput
              label={t('startDate')}
              value={startDate}
              onChangeText={setStartDate}
              placeholder="2026-01-01"
              autoCapitalize="none"
            />
            <TextInput
              label={t('insRenewal')}
              value={renewalDate}
              onChangeText={setRenewalDate}
              placeholder="2027-01-01"
              autoCapitalize="none"
            />
            <TextInput
              label={t('insPhone')}
              value={emergencyPhone}
              onChangeText={setEmergencyPhone}
              keyboardType="phone-pad"
              placeholder="+1 800 555 0100"
            />
            <TextInput
              label={t('notes')}
              value={notes}
              onChangeText={setNotes}
              placeholder={t('phInsNotes')}
              multiline
              numberOfLines={2}
            />

            <View style={styles.modalActions}>
              <Button
                title={t('cancel')}
                variant="secondary"
                style={styles.actionBtn}
                onPress={() => setModalVisible(false)}
              />
              <View style={{ width: 12 }} />
              <Button title={t('save')} style={styles.actionBtn} onPress={handleSave} />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20, paddingBottom: 32 },
  statsRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  statCard: { flex: 1, alignItems: 'center', padding: 12, marginBottom: 0 },
  addBtn: { marginBottom: 16 },
  emptyCard: { alignItems: 'center', paddingVertical: 36 },
  policyCard: { marginBottom: 12 },
  policyHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  shieldIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  iconActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { padding: 6 },
  metaRow: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 12 },
  metaItem: { flex: 1, alignItems: 'center' },
  callBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modal: { maxHeight: '90%', padding: 20, borderRadius: styling.borderRadius },
  label: { marginBottom: 8, fontWeight: '500' },
  petChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  petChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  modalActions: { flexDirection: 'row', marginTop: 8, paddingBottom: 24 },
  actionBtn: { flex: 1 },
});
