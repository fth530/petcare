import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Avatar } from '../components/Avatar';
import { usePetTone } from '../hooks/usePetTone';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { exportPetPassportAsPDF, exportVetVisitReportAsPDF } from '../services/PDFService';
import { formatAge, formatLocalizedDate } from '../utils/dateUtils';
import { localDayKey } from '../utils/todayItems';
import { fill } from '../i18n/translate';
import { Medication } from '../types/PetCare';
import { useIsPro } from '../hooks/useProSync';

type Props = NativeStackScreenProps<RootStackParamList, 'PetPassport'>;

export const PetPassportScreen: React.FC<Props> = ({ route, navigation }) => {
  const { petId } = route.params;
  const pet = usePetStore((s) => s.pets.find((p) => p.id === petId));
  const tone = usePetTone(petId);
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const [exporting, setExporting] = useState(false);
  const [exportingReport, setExportingReport] = useState(false);

  const isPro = useIsPro();
  const proSuffix = isPro ? '' : ` · ${t('proBadge')}`;

  const handleExportPDF = async () => {
    if (!pet) return;
    if (!isPro) { navigation.navigate('Pro', { reason: 'pdf' }); return; }
    setExporting(true);
    try {
      await exportPetPassportAsPDF(pet, language);
    } catch {
      Alert.alert(t('errorTitle'), t('pdfExportError'));
    } finally {
      setExporting(false);
    }
  };

  const handleExportVetReport = async () => {
    if (!pet) return;
    if (!isPro) { navigation.navigate('Pro', { reason: 'pdf' }); return; }
    setExportingReport(true);
    try {
      await exportVetVisitReportAsPDF(pet, language);
    } catch {
      Alert.alert(t('errorTitle'), t('pdfExportError'));
    } finally {
      setExportingReport(false);
    }
  };

  if (!pet) return null;

  const vaccines = pet.healthEvents
    // Only vaccines actually given: planned doses and ones marked not needed are not part of the record.
    .filter((e) => e.type === 'vaccine' && e.status !== 'planned' && e.status !== 'not_needed')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, 5);

  const todayKey = localDayKey(new Date());
  const activeMeds = (pet.medications ?? []).filter((m) => !m.endDate || localDayKey(m.endDate) >= todayKey);
  const freqText = (m: Medication): string => {
    switch (m.frequency) {
      case 'daily': return t('freqDaily');
      case 'weekly': return t('freqWeekly');
      case 'monthly': return t('freqMonthly');
      case 'as_needed': return t('freqAsNeeded');
      default: return m.customIntervalDays ? fill(t('everyNDays'), { n: m.customIntervalDays }) : t('freqCustom');
    }
  };

  const Section = ({ title, icon, children }: { title: string; icon: string; children: React.ReactNode }) => (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Ionicons name={icon as any} size={16} color={colors.primary[500]} />
        <Typography style={[styles.sectionTitle, { color: colors.text }]}>{title}</Typography>
      </View>
      {children}
    </View>
  );

  const InfoRow = ({ label, value }: { label: string; value: string }) => (
    <View style={[styles.infoRow, { borderBottomColor: colors.border }]}>
      <Typography variant="caption" style={{ color: colors.subtext, flex: 1 }}>{label}</Typography>
      <Typography style={{ color: colors.text, fontWeight: '500', flex: 2, textAlign: 'right' }}>{value}</Typography>
    </View>
  );

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      {/* Passport header */}
      <Card style={[styles.headerCard, { backgroundColor: tone.bg }]}>
        <View style={styles.passportHeader}>
          <View>
            <Typography style={{ color: tone.ink, opacity: 0.8, fontSize: 14 }}>{t('passportBadge')}</Typography>
            <Typography style={{ color: tone.ink, fontSize: 32, fontWeight: '700', marginTop: 4 }}>{pet.name}</Typography>
            <Typography style={{ color: tone.ink, opacity: 0.85, fontSize: 15, marginTop: 2 }}>
              {pet.breed} · {pet.type === 'dog' ? '🐕' : pet.type === 'cat' ? '🐈' : '🐾'}
            </Typography>
          </View>
          <Avatar
            pet={pet}
            uri={pet.avatarUri}
            size={88}
            style={{ backgroundColor: tone.deep }}
          />
        </View>
        <View style={[styles.passportIdRow, { borderTopColor: tone.deep }]}>
          <Typography style={{ color: tone.ink, opacity: 0.75, fontSize: 12 }}>ID: {pet.id.toUpperCase()}</Typography>
        </View>
      </Card>

      {/* Basic info */}
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <Section title={t('age')} icon="information-circle-outline">
          <InfoRow label={t('birthDateLabel')} value={pet.dateOfBirth ? formatLocalizedDate(pet.dateOfBirth, 'dd MMM yyyy', language) : '—'} />
          <InfoRow label={t('age')} value={pet.dateOfBirth ? (formatAge(pet.dateOfBirth, t) ?? '—') : '—'} />
          <InfoRow label={t('gender')} value={pet.gender === 'male' ? t('male') : t('female')} />
          <InfoRow label={t('weightLabel')} value={`${pet.weightKg} kg`} />
          <InfoRow label={t('microchipIdLabel')} value={pet.microchipId || '—'} />
          <InfoRow label={t('neuteredLabel')} value={pet.isNeutered ? t('yesLabel') : t('noUnknownLabel')} />
          {pet.allergies ? <InfoRow label={t('allergiesLabel')} value={pet.allergies} /> : null}
          {pet.chronicConditions ? <InfoRow label={t('chronicLabel')} value={pet.chronicConditions} /> : null}
          {pet.emergencyContact ? <InfoRow label={t('secEmergency')} value={pet.emergencyContact} /> : null}
        </Section>
      </Card>

      {/* Vet info */}
      {pet.vet.name || pet.vet.clinic ? (
        <Card style={[styles.card, { backgroundColor: colors.card }]}>
          <Section title={t('vetInfo')} icon="medical-outline">
            {pet.vet.name ? <InfoRow label={t('vetName')} value={pet.vet.name} /> : null}
            {pet.vet.clinic ? <InfoRow label={t('vetClinic')} value={pet.vet.clinic} /> : null}
            {pet.vet.phone ? <InfoRow label={t('vetPhone')} value={pet.vet.phone} /> : null}
          </Section>
        </Card>
      ) : null}

      {/* Vaccines */}
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <Section title={t('lastVaccines')} icon="shield-checkmark-outline">
          {vaccines.length === 0 ? (
            <Typography variant="caption" style={{ color: colors.subtext, padding: 8 }}>{t('noEvents')}</Typography>
          ) : (
            vaccines.map((v) => (
              <View key={v.id} style={[styles.vaccineRow, { borderBottomColor: colors.border }]}>
                <View style={[styles.vaccineDot, { backgroundColor: '#6c63ff' }]} />
                <View style={{ flex: 1 }}>
                  <Typography style={{ fontWeight: '600', color: colors.text }}>{v.title}</Typography>
                  <Typography variant="caption" style={{ color: colors.subtext }}>
                    {formatLocalizedDate(v.date, 'dd MMM yyyy', language)}
                    {v.nextDueDate ? ` → ${formatLocalizedDate(v.nextDueDate, 'dd MMM yyyy', language)}` : ''}
                  </Typography>
                </View>
              </View>
            ))
          )}
        </Section>
      </Card>

      {/* Active medications */}
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <Section title={t('activeMedications')} icon="medkit-outline">
          {activeMeds.length === 0 ? (
            <Typography variant="caption" style={{ color: colors.subtext, padding: 8 }}>{t('noMedications')}</Typography>
          ) : (
            activeMeds.map((m) => (
              <View key={m.id} style={[styles.vaccineRow, { borderBottomColor: colors.border }]}>
                <View style={[styles.vaccineDot, { backgroundColor: '#f59e0b' }]} />
                <View style={{ flex: 1 }}>
                  <Typography style={{ fontWeight: '600', color: colors.text }}>{m.name}</Typography>
                  <Typography variant="caption" style={{ color: colors.subtext }}>{m.dosage} · {freqText(m)}</Typography>
                </View>
              </View>
            ))
          )}
        </Section>
      </Card>

      {/* Export buttons */}
      <Button
        title={exporting ? t('generatingPdf') : `${t('exportPassport')}${proSuffix}`}
        onPress={handleExportPDF}
        style={styles.exportBtn}
        accessibilityLabel={t('exportPassport')}
      />
      <Button
        title={exportingReport ? t('generatingPdf') : `${t('vetVisitReport')}${proSuffix}`}
        variant="secondary"
        onPress={handleExportVetReport}
        style={{ marginBottom: 12 }}
        accessibilityLabel={t('vetVisitReport')}
      />
      <Button
        title={t('lostPetPoster')}
        variant="danger"
        onPress={() => navigation.navigate('LostPetPoster', { petId })}
        style={{ marginBottom: 24 }}
        accessibilityLabel={t('lostPetPoster')}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20 },
  headerCard: { marginBottom: 16, padding: 20 },
  passportHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  passportIdRow: { borderTopWidth: 1, marginTop: 16, paddingTop: 10 },
  card: { marginBottom: 12, padding: 0, overflow: 'hidden' },
  section: { padding: 16 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12 },
  sectionTitle: { fontSize: 16, fontWeight: '600' },
  infoRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 1 },
  vaccineRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, gap: 10 },
  vaccineDot: { width: 8, height: 8, borderRadius: 4 },
  exportBtn: { marginTop: 8, marginBottom: 16 },
});
