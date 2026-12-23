import React, { useState, useMemo } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Alert, Modal } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { parseReminderTime } from '../services/NotificationService';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { TextInput } from '../components/TextInput';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { fill } from '../i18n/translate';
import { addMedicationReminderToCalendar } from '../services/CalendarService';
import { Medication } from '../types/PetCare';
import { formatLocalizedDate } from '../utils/dateUtils';

type Props = NativeStackScreenProps<RootStackParamList, 'Medications'>;
type Frequency = Medication['frequency'];

const FREQ_OPTIONS: Frequency[] = ['daily', 'weekly', 'monthly', 'as_needed', 'custom'];

const isValidIsoDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v).getTime());
const todayStr = () => new Date().toISOString().split('T')[0];

export const MedicationsScreen: React.FC<Props> = ({ route }) => {
  const { petId } = route.params;
  const pet = usePetStore((s) => s.pets.find((p) => p.id === petId));
  const addMedication = usePetStore((s) => s.addMedication);
  const updateMedication = usePetStore((s) => s.updateMedication);
  const deleteMedication = usePetStore((s) => s.deleteMedication);
  const logMedicationDose = usePetStore((s) => s.logMedicationDose);
  const { colors } = useTheme();
  const { t, language } = useTranslation();

  const [modalVisible, setModalVisible] = useState(false);
  const [editingMedId, setEditingMedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('daily');
  const [customIntervalStr, setCustomIntervalStr] = useState('90');
  const [reminderTimesStr, setReminderTimesStr] = useState('');
  const [startDate, setStartDate] = useState(todayStr());
  const [endDate, setEndDate] = useState('');
  const [notes, setNotes] = useState('');

  const sortedMeds = useMemo(() =>
    [...(pet?.medications ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [pet?.medications]
  );

  const freqLabel: Record<Frequency, string> = {
    daily: t('freqDaily'),
    weekly: t('freqWeekly'),
    monthly: t('freqMonthly'),
    as_needed: t('freqAsNeeded'),
    custom: t('freqCustom'),
  };

  const formatMedSchedule = (med: Medication): string => {
    const base =
      med.frequency === 'custom' && med.customIntervalDays
        ? fill(t('everyNDays'), { n: med.customIntervalDays })
        : freqLabel[med.frequency];
    return med.reminderTimes?.length ? `${base} · ${med.reminderTimes.join(', ')}` : base;
  };

  const resetForm = () => {
    setEditingMedId(null);
    setName('');
    setDosage('');
    setFrequency('daily');
    setCustomIntervalStr('90');
    setReminderTimesStr('');
    setStartDate(todayStr());
    setEndDate('');
    setNotes('');
  };

  const openAddModal = () => {
    resetForm();
    setModalVisible(true);
  };

  const openEditModal = (med: Medication) => {
    setEditingMedId(med.id);
    setName(med.name);
    setDosage(med.dosage);
    setFrequency(med.frequency);
    setCustomIntervalStr(med.customIntervalDays ? String(med.customIntervalDays) : '90');
    setReminderTimesStr(med.reminderTimes?.join(', ') ?? '');
    setStartDate(med.startDate.split('T')[0]);
    setEndDate(med.endDate ? med.endDate.split('T')[0] : '');
    setNotes(med.notes ?? '');
    setModalVisible(true);
  };

  const handleSave = () => {
    if (!name.trim() || !dosage.trim()) return;
    if (!isValidIsoDate(startDate)) { Alert.alert(t('invalidDate'), t('invalidDateMsg')); return; }
    if (endDate && !isValidIsoDate(endDate)) { Alert.alert(t('invalidDate'), t('invalidDateMsg')); return; }
    const customDays = frequency === 'custom' ? parseInt(customIntervalStr, 10) : undefined;
    if (frequency === 'custom' && (!customDays || isNaN(customDays) || customDays < 1)) {
      Alert.alert(t('invalidDuration'), t('durationPositiveMsg'));
      return;
    }
    const parsedTimes = reminderTimesStr
      .split(',')
      .map((s) => parseReminderTime(s))
      .filter((p): p is { hour: number; minute: number } => p !== null)
      .map((p) => `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`);

    const payload = {
      name: name.trim(),
      dosage: dosage.trim(),
      frequency,
      customIntervalDays: customDays,
      reminderTimes: parsedTimes.length ? parsedTimes : undefined,
      startDate: new Date(startDate).toISOString(),
      endDate: endDate ? new Date(endDate).toISOString() : undefined,
      notes: notes.trim() || undefined,
    };
    if (editingMedId) {
      updateMedication(petId, editingMedId, payload);
    } else {
      addMedication(petId, payload);
    }
    setModalVisible(false);
    resetForm();
  };

  const handleDelete = (medId: string) => {
    Alert.alert(t('deleteMedication'), t('deleteMedicationConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('delete'), style: 'destructive', onPress: () => deleteMedication(petId, medId) },
    ]);
  };

  const handleAddToCalendar = async (med: Medication) => {
    if (!pet) return;
    const success = await addMedicationReminderToCalendar(pet.name, med.name, med.dosage, new Date());
    Alert.alert(
      success ? t('addedToCalendar') : t('permissionNeeded'),
      success ? `"${med.name}" ${t('eventAddedMsg')}` : t('calendarPermissionMsg')
    );
  };

  const handleLogDose = (medId: string) => {
    logMedicationDose(petId, medId);
    Alert.alert('✓', t('doseLogged'));
  };

  if (!pet) return null;

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      <Button title={`+ ${t('addMedication')}`} onPress={openAddModal} style={styles.addBtn} accessibilityLabel={t('addMedication')} />

      {sortedMeds.length === 0 ? (
        <Card style={[styles.emptyCard, { backgroundColor: colors.card }]}>
          <Ionicons name="medkit-outline" size={48} color={colors.neutral[300]} />
          <Typography variant="caption" style={{ color: colors.subtext, marginTop: 12, textAlign: 'center' }}>{t('noMedications')}</Typography>
        </Card>
      ) : (
        sortedMeds.map((med) => {
          const lastDose = med.logs.length
            ? [...med.logs].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())[0]
            : null;
          return (
            <Card key={med.id} style={[styles.medCard, { backgroundColor: colors.card }]}>
              <View style={styles.medHeader}>
                <View style={[styles.medIcon, { backgroundColor: colors.primary[100] }]}>
                  <Ionicons name="medical-outline" size={22} color={colors.primary[700]} />
                </View>
                <View style={{ flex: 1 }}>
                  <Typography style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{med.name}</Typography>
                  <Typography variant="caption" style={{ color: colors.subtext }}>{med.dosage} · {formatMedSchedule(med)}</Typography>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Pressable onPress={() => handleAddToCalendar(med)} accessibilityRole="button" accessibilityLabel={t('calendar')}>
                    <Ionicons name="calendar-outline" size={18} color={colors.primary[500]} />
                  </Pressable>
                  <Pressable onPress={() => openEditModal(med)} accessibilityRole="button" accessibilityLabel={t('editMedication')}>
                    <Ionicons name="create-outline" size={18} color={colors.subtext} />
                  </Pressable>
                  <Pressable onPress={() => handleDelete(med.id)} accessibilityRole="button" accessibilityLabel={t('delete')}>
                    <Ionicons name="trash-outline" size={18} color={colors.error} />
                  </Pressable>
                </View>
              </View>

              <View style={[styles.medInfo, { borderTopColor: colors.border }]}>
                <View style={styles.infoItem}>
                  <Typography variant="caption" style={{ color: colors.subtext }}>{t('startDate').replace(/\s*\([^)]*\)$/, '')}</Typography>
                  <Typography style={{ color: colors.text, fontWeight: '500' }}>{formatLocalizedDate(med.startDate, 'dd MMM yyyy', language)}</Typography>
                </View>
                <View style={styles.infoItem}>
                  <Typography variant="caption" style={{ color: colors.subtext }}>{t('lastDose')}</Typography>
                  <Typography style={{ color: colors.text, fontWeight: '500' }}>
                    {lastDose ? formatLocalizedDate(lastDose.date, 'dd MMM', language) : '—'}
                  </Typography>
                </View>
                <View style={styles.infoItem}>
                  <Typography variant="caption" style={{ color: colors.subtext }}>{t('totalDoses')}</Typography>
                  <Typography style={{ color: colors.text, fontWeight: '500' }}>{med.logs.length}</Typography>
                </View>
              </View>

              {med.notes ? (
                <Typography variant="caption" style={[styles.medNotes, { color: colors.subtext, borderTopColor: colors.border }]}>{med.notes}</Typography>
              ) : null}

              <Button title={t('logDose')} onPress={() => handleLogDose(med.id)} style={styles.logBtn} accessibilityLabel={t('logDose')} />
            </Card>
          );
        })
      )}

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.overlay}>
          <ScrollView style={[styles.modal, { backgroundColor: colors.card }]} keyboardShouldPersistTaps="handled">
            <Typography variant="heading" style={{ marginBottom: 16, color: colors.text }}>
              {editingMedId ? t('editMedication') : t('addMedication')}
            </Typography>

            <TextInput label={`${t('medicationName')} *`} value={name} onChangeText={setName} placeholder={fill(t('phEg'), { x: 'Heartgard Plus' })} />
            <TextInput label={`${t('dosage')} *`} value={dosage} onChangeText={setDosage} placeholder={t('phDosage')} />

            <Typography variant="caption" style={[styles.label, { color: colors.subtext }]}>{t('frequency')}</Typography>
            <View style={styles.freqRow}>
              {FREQ_OPTIONS.map((f) => (
                <Pressable key={f} onPress={() => setFrequency(f)}
                  style={[styles.freqBtn, { borderColor: frequency === f ? colors.primary[500] : colors.border, backgroundColor: frequency === f ? colors.primary[100] : colors.background }]}
                  accessibilityRole="button">
                  <Typography style={{ fontSize: 12, color: frequency === f ? colors.primary[700] : colors.subtext }}>{freqLabel[f]}</Typography>
                </Pressable>
              ))}
            </View>

            {frequency === 'custom' && (
              <TextInput
                label={t('repeatEveryDaysLabel')}
                value={customIntervalStr}
                onChangeText={setCustomIntervalStr}
                keyboardType="numeric"
                placeholder={t('phInterval')}
              />
            )}
            <TextInput
              label={t('doseTimesLabel')}
              value={reminderTimesStr}
              onChangeText={setReminderTimesStr}
              placeholder={fill(t('phEg'), { x: '08:00, 20:00' })}
              autoCapitalize="none"
            />
            <TextInput label={t('startDate')} value={startDate} onChangeText={setStartDate} autoCapitalize="none" autoCorrect={false} placeholder="2025-01-01" />
            <TextInput label={t('endDate')} value={endDate} onChangeText={setEndDate} autoCapitalize="none" autoCorrect={false} placeholder="2025-12-31" />
            <TextInput label={t('notes')} value={notes} onChangeText={setNotes} placeholder={t('phNotes')} multiline numberOfLines={2} />

            <View style={styles.actionRow}>
              <Button title={t('cancel')} variant="secondary" style={styles.actionBtn} onPress={() => setModalVisible(false)} />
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
  content: { padding: 16 },
  addBtn: { marginBottom: 16 },
  emptyCard: { alignItems: 'center', paddingVertical: 32 },
  medCard: { marginBottom: 12, padding: 16 },
  medHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  medIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  medInfo: { flexDirection: 'row', borderTopWidth: 1, paddingTop: 12, marginBottom: 12 },
  infoItem: { flex: 1, alignItems: 'center' },
  medNotes: { fontStyle: 'italic', borderTopWidth: 1, paddingTop: 8, marginBottom: 12 },
  logBtn: { marginTop: 4 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  modal: { maxHeight: '90%', padding: 24, borderRadius: styling.borderRadius },
  label: { marginBottom: 8, fontWeight: '500' },
  freqRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  freqBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
  actionRow: { flexDirection: 'row', marginTop: 8, paddingBottom: 24 },
  actionBtn: { flex: 1 },
});
