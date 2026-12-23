import React, { useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Modal, Switch } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { differenceInCalendarDays, parseISO } from 'date-fns';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { HealthEvent } from '../types/PetCare';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { formatDueDate, relativeDue } from '../utils/dateUtils';
import { vaccineDueDate, VACCINE_SOON_DAYS } from '../utils/todayItems';
import { buildVaccinePlan, PlannedDose, templateForPet } from '../constants/vaccineTemplates';

type Props = NativeStackScreenProps<RootStackParamList, 'VaccinePlan'>;

export const VaccinePlanScreen: React.FC<Props> = ({ route, navigation }) => {
  const { petId } = route.params;
  const pet = usePetStore((s) => s.pets.find((p) => p.id === petId));
  const addPlannedVaccines = usePetStore((s) => s.addPlannedVaccines);
  const markVaccineDone = usePetStore((s) => s.markVaccineDone);
  const markVaccineNotNeeded = usePetStore((s) => s.markVaccineNotNeeded);
  const restoreVaccine = usePetStore((s) => s.restoreVaccine);
  const { colors } = useTheme();
  const { t, language } = useTranslation();

  const [pickerOpen, setPickerOpen] = useState(false);
  const [includeOptional, setIncludeOptional] = useState(false);
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());

  const template = pet ? templateForPet(pet) : null;
  const preview = useMemo(
    () => (pet && template ? buildVaccinePlan(pet, template, { includeOptional }) : []),
    [pet, template, includeOptional],
  );

  const vaccines = useMemo(() => (pet?.healthEvents ?? []).filter((e) => e.type === 'vaccine'), [pet?.healthEvents]);
  const upcoming = vaccines
    .map((e) => ({ e, due: vaccineDueDate(e) }))
    .filter((x): x is { e: HealthEvent; due: string } => Boolean(x.due))
    .sort((a, b) => a.due.localeCompare(b.due));
  const done = vaccines
    .filter((e) => e.status === 'done' || !e.status)
    .sort((a, b) => b.date.localeCompare(a.date));
  const notNeeded = vaccines.filter((e) => e.status === 'not_needed');

  if (!pet) return null;

  const doseTitle = (d: PlannedDose) => {
    const name = t(d.nameKey);
    const label = d.kind === 'dose' ? t('doseN').replace('{n}', String(d.doseNumber))
      : d.kind === 'booster' ? t('boosterDose') : t('catchUpDose');
    return { title: `${name} · ${label}`, seriesTitle: name };
  };

  const relative = (iso: string) => relativeDue(differenceInCalendarDays(parseISO(iso), new Date()), t);

  const addPlan = () => {
    const chosen = preview.filter((d) => !unchecked.has(d.planId));
    addPlannedVaccines(petId, chosen.map((d) => ({ ...doseTitle(d), date: d.date, planId: d.planId, repeatMonths: d.repeatMonths })));
    setPickerOpen(false);
    setUnchecked(new Set());
  };

  const toggle = (planId: string) => {
    setUnchecked((prev) => {
      const next = new Set(prev);
      if (next.has(planId)) next.delete(planId); else next.add(planId);
      return next;
    });
  };

  const openEdit = (eventId: string) => navigation.navigate('AddEditHealthEvent', { petId, eventId });

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={[styles.note, { backgroundColor: colors.violet[100] }]}>
        <Ionicons name="information-circle-outline" size={20} color={colors.violet[500]} />
        <View style={{ flex: 1, marginLeft: 8 }}>
          <Typography style={{ color: colors.text, fontSize: 13 }}>{t('vaccineDisclaimer')}</Typography>
          <Typography variant="caption" style={{ color: colors.subtext, marginTop: 4, fontSize: 11 }}>{t('templateSources')}</Typography>
        </View>
      </View>

      <View style={styles.actions}>
        {template && (
          <Button title={t('planFromTemplate')} style={{ flex: 1 }} onPress={() => setPickerOpen(true)} />
        )}
        <Pressable onPress={() => navigation.navigate('AddEditHealthEvent', { petId })} style={[styles.addBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
          accessibilityRole="button" accessibilityLabel={t('add')}>
          <Ionicons name="add" size={22} color={colors.primary[700]} />
        </Pressable>
      </View>

      {vaccines.length === 0 && (
        <Typography style={{ color: colors.subtext, textAlign: 'center', marginVertical: 24 }}>{t('noVaccinesYet')}</Typography>
      )}

      {upcoming.length > 0 && (
        <Card style={styles.section}>
          <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]} accessibilityRole="header">{t('sectionUpcoming')}</Typography>
          {upcoming.map(({ e, due }, i) => {
            const days = differenceInCalendarDays(parseISO(due), new Date());
            const late = days < 0;
            const soon = days <= VACCINE_SOON_DAYS * 2;
            return (
              <View key={e.id} style={[styles.upRow, { borderBottomColor: colors.border, borderBottomWidth: i < upcoming.length - 1 ? 1 : 0 }]}>
                <Pressable onPress={() => openEdit(e.id)} accessibilityRole="button" accessibilityLabel={e.title}>
                  <Typography style={{ color: colors.text, fontWeight: '600' }}>{e.title}</Typography>
                  <Typography variant="caption" style={{ color: late ? colors.error : colors.subtext, marginTop: 2 }}>
                    {formatDueDate(due, language)} · {relative(due)}
                  </Typography>
                  {e.repeatMonths ? (
                    <Typography variant="caption" style={{ color: colors.subtext, marginTop: 1 }}>
                      {t('repeatsEvery').replace('{n}', String(e.repeatMonths))}
                    </Typography>
                  ) : null}
                </Pressable>
                {/* Buttons sit under the text so a long name never gets squeezed. The filled button is
                    only for doses that are due now or soon; a dose a year away gets a quiet one. */}
                <View style={styles.rowBtns}>
                  <Pressable onPress={() => markVaccineDone(petId, e.id)}
                    style={[styles.pill, soon ? { backgroundColor: colors.primary[500] } : { borderColor: colors.primary[500], borderWidth: 1 }]}
                    accessibilityRole="button" accessibilityLabel={`${t('actionDone')} ${e.title}`}>
                    <Typography style={soon ? styles.pillTextOn : { color: colors.primary[700], fontWeight: '700', fontSize: 12 }}>{t('actionDone')}</Typography>
                  </Pressable>
                  {e.status === 'planned' && (
                    <Pressable onPress={() => markVaccineNotNeeded(petId, e.id)} style={[styles.pill, { borderColor: colors.border, borderWidth: 1 }]}
                      accessibilityRole="button" accessibilityLabel={`${t('notNeeded')} ${e.title}`}>
                      <Typography style={{ color: colors.subtext, fontWeight: '600', fontSize: 12 }}>{t('notNeeded')}</Typography>
                    </Pressable>
                  )}
                </View>
              </View>
            );
          })}
        </Card>
      )}

      {done.length > 0 && (
        <Card style={styles.section}>
          <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]} accessibilityRole="header">{t('sectionDone')}</Typography>
          {done.map((e, i) => (
            <Pressable key={e.id} onPress={() => openEdit(e.id)} accessibilityRole="button"
              style={[styles.row, { borderBottomColor: colors.border, borderBottomWidth: i < done.length - 1 ? 1 : 0 }]}>
              <Ionicons name="checkmark-circle" size={20} color={colors.success} />
              <Typography style={{ color: colors.text, flex: 1, marginLeft: 8 }}>{e.title}</Typography>
              <Typography variant="caption" style={{ color: colors.subtext }}>{formatDueDate(e.date, language)}</Typography>
            </Pressable>
          ))}
        </Card>
      )}

      {notNeeded.length > 0 && (
        <Card style={styles.section}>
          <Typography variant="caption" style={[styles.sectionLabel, { color: colors.subtext }]} accessibilityRole="header">{t('sectionNotNeeded')}</Typography>
          {notNeeded.map((e, i) => (
            <View key={e.id} style={[styles.row, { borderBottomColor: colors.border, borderBottomWidth: i < notNeeded.length - 1 ? 1 : 0 }]}>
              <Typography style={{ color: colors.subtext, flex: 1, textDecorationLine: 'line-through' }}>{e.title}</Typography>
              <Pressable onPress={() => restoreVaccine(petId, e.id)} accessibilityRole="button" accessibilityLabel={`${t('undo')} ${e.title}`}>
                <Typography style={{ color: colors.primary[700], fontWeight: '600' }}>{t('undo')}</Typography>
              </Pressable>
            </View>
          ))}
        </Card>
      )}

      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: colors.card }]}>
            <Typography variant="heading" style={{ color: colors.text, marginBottom: 4 }}>{template ? t(template.nameKey) : ''}</Typography>
            {!pet.dateOfBirth && (
              <Typography variant="caption" style={{ color: colors.warning, marginBottom: 6 }}>{t('noBirthDatePlan')}</Typography>
            )}
            <View style={styles.switchRow}>
              <Typography style={{ color: colors.text, flex: 1 }}>{t('includeOptional')}</Typography>
              <Switch value={includeOptional} onValueChange={setIncludeOptional} accessibilityLabel={t('includeOptional')} />
            </View>
            <ScrollView style={{ maxHeight: 360 }}>
              {preview.map((d) => {
                const on = !unchecked.has(d.planId);
                const { title } = doseTitle(d);
                return (
                  <Pressable key={d.planId} onPress={() => toggle(d.planId)} style={[styles.row, { borderBottomColor: colors.border, borderBottomWidth: 1 }]}
                    accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={title}>
                    <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.primary[500] : colors.neutral[300]} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Typography style={{ color: colors.text, fontWeight: '600' }}>{title}</Typography>
                      <Typography variant="caption" style={{ color: colors.subtext }}>
                        {formatDueDate(d.date, language)}
                        {d.optional ? ` · ${t('optionalTag')}` : ''}
                        {d.repeatMonths ? ` · ${t('repeatsEvery').replace('{n}', String(d.repeatMonths))}` : ''}
                      </Typography>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Typography variant="caption" style={{ color: colors.subtext, marginTop: 8 }}>{t('pastDosesSkipped')}</Typography>
            <View style={styles.sheetBtns}>
              <Button title={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setPickerOpen(false)} />
              <View style={{ width: 12 }} />
              <Button title={t('addPlan')} style={{ flex: 1 }} onPress={addPlan} />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48 },
  note: { flexDirection: 'row', padding: 12, borderRadius: 14, marginBottom: 12 },
  actions: { flexDirection: 'row', gap: 10, marginBottom: 12, alignItems: 'center' },
  addBtn: { width: 48, height: 48, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  section: { padding: 14, marginBottom: 12 },
  sectionLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
  rowBtns: { flexDirection: 'row', gap: 8, marginTop: 8 },
  upRow: { paddingVertical: 12 },
  pill: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10 },
  pillTextOn: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { padding: 20, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8 },
  sheetBtns: { flexDirection: 'row', marginTop: 14 },
});
