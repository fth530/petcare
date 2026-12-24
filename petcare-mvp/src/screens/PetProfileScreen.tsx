import React, { useState, useMemo, useCallback } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Modal, Alert, Keyboard, Linking } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Avatar } from '../components/Avatar';
import { ProgressBar } from '../components/ProgressBar';
import { Button } from '../components/Button';
import { TextInput } from '../components/TextInput';
import { heroGradient, styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { parseISO } from 'date-fns';
import { FOOD_MAX_GRAMS, HEALTH_EVENTS_DISPLAY_LIMIT } from '../constants';
import { formatAge, formatDueDate, formatLocalizedDate } from '../utils/dateUtils';
import { isCareTaskDue, isMedicationDue, vaccineDueDate } from '../utils/todayItems';
import { useFeedingGuard } from '../hooks/useFeedingGuard';
import { shareHealthSummary } from '../services/ExportService';
import { parseDecimal } from '../utils/numbers';
import { foodTargetFor } from '../utils/foodTarget';
import { fill } from '../i18n/translate';
import { PetPhotoSheet } from '../components/PetPhotoSheet';
import { forgetPetPhoto } from '../services/PetPhotoService';

type Props = NativeStackScreenProps<RootStackParamList, 'PetProfile'>;

export const PetProfileScreen: React.FC<Props> = ({ route, navigation }) => {
  const { petId } = route.params;
  const pet = usePetStore((s) => s.pets.find((p) => p.id === petId));
  const addFoodLog = usePetStore((s) => s.addFoodLog);
  const addWaterLog = usePetStore((s) => s.addWaterLog);
  const addWeightLog = usePetStore((s) => s.addWeightLog);
  const deleteHealthEvent = usePetStore((s) => s.deleteHealthEvent);
  const logMedicationDose = usePetStore((s) => s.logMedicationDose);
  const markCareTaskDone = usePetStore((s) => s.markCareTaskDone);
  const updatePet = usePetStore((s) => s.updatePet);
  const [photoSheetVisible, setPhotoSheetVisible] = useState(false);
  const { colors, isDark } = useTheme();
  const { t, language } = useTranslation();

  const [foodModalVisible, setFoodModalVisible] = useState(false);
  const [weightModalVisible, setWeightModalVisible] = useState(false);
  const [foodAmount, setFoodAmount] = useState('');
  const [weightInput, setWeightInput] = useState('');

  React.useLayoutEffect(() => {
    if (!pet) return;
    navigation.setOptions({
      title: pet.name,
      headerRight: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16, paddingRight: 16 }}>
          <Pressable onPress={() => shareHealthSummary(pet).catch(() => {})} accessibilityRole="button" accessibilityLabel={t('shareProfile')}>
            <Ionicons name="share-outline" size={22} color={colors.primary[700]} />
          </Pressable>
          <Pressable onPress={() => navigation.navigate('AddEditPet', { petId })} accessibilityRole="button" accessibilityLabel={t('edit')}>
            <Typography style={{ color: colors.primary[700], fontWeight: '600' }}>{t('edit')}</Typography>
          </Pressable>
        </View>
      ),
    });
  }, [navigation, petId, pet, colors, t]);

  const today = useMemo(() => new Date().toISOString().split('T')[0], []);
  const foodTarget = pet ? foodTargetFor(pet) : 300;
  const waterTarget = pet?.waterTargetServings ?? 4;

  const todaysFood = useMemo(() =>
    pet?.foodLogs.filter((l) => l.date.startsWith(today)).reduce((s, l) => s + l.amountGrams, 0) ?? 0,
    [pet?.foodLogs, today]);
  const todaysWater = useMemo(() =>
    pet?.waterLogs.filter((l) => l.date.startsWith(today)).reduce((s, l) => s + l.servings, 0) ?? 0,
    [pet?.waterLogs, today]);
  const foodProgress = useMemo(() => Math.min(todaysFood / foodTarget, 1), [todaysFood, foodTarget]);
  const waterProgress = useMemo(() => Math.min(todaysWater / waterTarget, 1), [todaysWater, waterTarget]);

  const lastFed = useMemo(() => {
    if (!pet || pet.foodLogs.length === 0) return t('noneFed');
    return formatLocalizedDate(pet.foodLogs[pet.foodLogs.length - 1].date, 'h:mm a', language);
  }, [pet?.foodLogs, t]);

  const recentEvents = useMemo(
    () =>
      [...(pet?.healthEvents ?? [])]
        .sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime())
        .slice(0, HEALTH_EVENTS_DISPLAY_LIMIT),
    [pet?.healthEvents]
  );

  const nextVaccine = useMemo(() => {
    if (!pet) return null;
    return (
      pet.healthEvents
        .map((e) => ({ event: e, dueDate: vaccineDueDate(e) }))
        .filter((x): x is { event: typeof x.event; dueDate: string } => Boolean(x.dueDate))
        .sort((a, b) => parseISO(a.dueDate).getTime() - parseISO(b.dueDate).getTime())[0] ?? null
    );
  }, [pet?.healthEvents]);

  type QuickItem = { icon: string; color: string; label: string; screen: string; noParam?: boolean };
  const quickGroups: { title: string; rows: QuickItem[][] }[] = [
    { title: t('groupHealth'), rows: [[
      { icon: 'shield-checkmark-outline', color: colors.violet[500], label: t('vaccinePlan'), screen: 'VaccinePlan' },
      { icon: 'medkit-outline', color: colors.primary[500], label: t('medications'), screen: 'Medications' },
      { icon: 'id-card-outline', color: colors.primary[700], label: t('petPassport'), screen: 'PetPassport' },
      { icon: 'pulse-outline', color: colors.error, label: t('symptoms'), screen: 'Symptoms' },
    ], [
      { icon: 'map-outline', color: colors.teal[500], label: t('vetMap'), screen: 'VetMap', noParam: true },
      { icon: 'umbrella-outline', color: colors.success, label: t('insurance'), screen: 'Insurance', noParam: true },
      { icon: 'warning-outline', color: colors.error, label: t('toxicGuide'), screen: 'ToxicGuide' },
      { icon: 'qr-code-outline', color: colors.primary[700], label: t('shareCard'), screen: 'PetShare' },
    ]] },
    { title: t('groupDailyCare'), rows: [[
      { icon: 'checkmark-circle-outline', color: colors.success, label: t('careSchedule'), screen: 'CareSchedule' },
      { icon: 'walk-outline', color: colors.success, label: t('activities'), screen: 'ActivityLog' },
      { icon: 'cut-outline', color: colors.violet[500], label: t('grooming'), screen: 'Grooming' },
      { icon: 'nutrition-outline', color: colors.warning, label: t('nutritionAnalysis'), screen: 'Nutrition' },
    ]] },
    { title: t('groupTools'), rows: [[
      { icon: 'trending-up-outline', color: colors.primary[500], label: t('weightHistory'), screen: 'WeightHistory' },
      { icon: 'bar-chart-outline', color: colors.teal[500], label: t('stats'), screen: 'Statistics' },
      { icon: 'calendar-outline', color: colors.warning, label: t('calendar'), screen: 'Calendar' },
      { icon: 'wallet-outline', color: colors.violet[500], label: t('budget'), screen: 'Budget' },
    ], [
      { icon: 'images-outline', color: colors.primary[500], label: t('photos'), screen: 'PhotoAlbum' },
      { icon: 'sparkles-outline', color: colors.warning, label: t('aiAdvice'), screen: 'AIAdvice' },
      { icon: 'cube-outline', color: colors.teal[500], label: t('stockTitle'), screen: 'Supplies' },
    ]] },
  ];

  const lastFoodAmount = pet && pet.foodLogs.length > 0 ? pet.foodLogs[pet.foodLogs.length - 1].amountGrams : null;
  const foodPresets = useMemo(() => {
    const values = [lastFoodAmount, Math.round(foodTarget / 3 / 10) * 10, Math.round(foodTarget / 2 / 10) * 10]
      .filter((v): v is number => typeof v === 'number' && v > 0 && v <= FOOD_MAX_GRAMS);
    return Array.from(new Set(values));
  }, [lastFoodAmount, foodTarget]);

  const feedingGuard = useFeedingGuard();

  /** Logs a meal, asking first when the pet was fed in the last two hours. */
  const logFood = useCallback((amount: number) => {
    const run = () => {
      addFoodLog(petId, { date: new Date().toISOString(), amountGrams: amount });
      Keyboard.dismiss(); setFoodModalVisible(false); setFoodAmount('');
    };
    if (!pet || feedingGuard(pet, amount, run)) run();
  }, [petId, pet, addFoodLog, feedingGuard]);

  const logPresetFood = logFood;

  const handleAddFood = useCallback(() => {
    const amount = parseInt(foodAmount, 10);
    if (!isNaN(amount) && amount > 0 && amount <= FOOD_MAX_GRAMS) logFood(amount);
  }, [foodAmount, logFood]);

  const handleAddWeight = useCallback(() => {
    const kg = parseDecimal(weightInput);
    if (!isNaN(kg) && kg > 0 && kg < 1000) {
      addWeightLog(petId, { date: new Date().toISOString(), weightKg: kg });
      Keyboard.dismiss(); setWeightModalVisible(false); setWeightInput('');
    }
  }, [weightInput, petId, addWeightLog]);

  const handleAddWater = useCallback(() => {
    addWaterLog(petId, { date: new Date().toISOString(), servings: 1 });
  }, [petId, addWaterLog]);

  const dailyChecklist = useMemo(() => {
    if (!pet) return [];
    const now = new Date();
    const items: Array<{ id: string; label: string; done: boolean; onPress: () => void }> = [
      {
        id: 'chk-food',
        label: `${t('food')} (${todaysFood}/${foodTarget}g)`,
        done: todaysFood >= foodTarget,
        onPress: () => setFoodModalVisible(true),
      },
      {
        id: 'chk-water',
        label: `${t('water')} (${todaysWater}/${waterTarget} ${t('servings')})`,
        done: todaysWater >= waterTarget,
        onPress: handleAddWater,
      },
    ];

    for (const med of pet.medications ?? []) {
      const doneToday = med.logs.some((l) => l.date.startsWith(today));
      if (isMedicationDue(med, now) || doneToday) {
        items.push({
          id: `chk-med-${med.id}`,
          label: `${med.name} (${med.dosage})`,
          done: doneToday,
          onPress: () => {
            if (!doneToday) logMedicationDose(petId, med.id);
          },
        });
      }
    }

    for (const task of pet.careTasks ?? []) {
      const doneToday = Boolean(task.lastDone?.startsWith(today));
      const isDue = isCareTaskDue(task, now);
      if (isDue || doneToday) {
        items.push({
          id: `chk-care-${task.id}`,
          label: task.name,
          done: doneToday,
          onPress: () => {
            if (!doneToday) markCareTaskDone(petId, task.id);
          },
        });
      }
    }

    return items;
  }, [pet, todaysFood, foodTarget, todaysWater, waterTarget, today, handleAddWater, logMedicationDose, markCareTaskDone, petId, t]);

  const handleLongPressEvent = useCallback((eventId: string, title: string) => {
    Alert.alert(t('deleteEvent'), fill(t('removeItemConfirm'), { name: title }), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('delete'), style: 'destructive', onPress: () => deleteHealthEvent(petId, eventId) },
    ]);
  }, [petId, deleteHealthEvent, t]);

  const callVet = useCallback(() => {
    if (pet?.vet?.phone) Linking.openURL(`tel:${pet.vet.phone}`);
  }, [pet?.vet?.phone]);

  if (!pet) {
    return (
      <View style={[styles.missingContainer, { backgroundColor: colors.background }]}>
        <Typography variant="caption" style={{ color: colors.subtext }}>{t('petNotFound')}</Typography>
      </View>
    );
  }

  const age = pet.dateOfBirth ? formatAge(pet.dateOfBirth, t) : null;

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} showsVerticalScrollIndicator={false}>
      {/* Header */}
      <LinearGradient
        colors={isDark ? heroGradient.dark : heroGradient.light}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <Pressable
          onPress={() => setPhotoSheetVisible(true)}
          style={styles.heroAvatarRing}
          accessibilityRole="button"
          accessibilityLabel={pet.avatarUri ? t('tapToChangePhoto') : t('photoAdd')}
          testID="profile-photo"
        >
          <Avatar uri={pet.avatarUri} size={76} />
          <View style={[styles.heroCameraBadge, { backgroundColor: colors.accent[500] }]}>
            <Ionicons name={pet.avatarUri ? 'camera' : 'add'} size={15} color="#fff" />
          </View>
        </Pressable>
        <View style={{ flex: 1 }}>
          <Typography variant="heading" style={styles.petName}>{pet.name}</Typography>
          <Typography style={styles.heroSub}>{[pet.breed, `${pet.weightKg} kg`].filter(Boolean).join(' · ')}</Typography>
          {age && <Typography style={styles.heroAge}>{t('age')}: {age}</Typography>}
        </View>
      </LinearGradient>

      {/* Stat cards */}
      <View style={styles.statsRow}>
        {[
          { icon: 'scale-bathroom', color: colors.primary[700], value: `${pet.weightKg} kg`, label: t('weightLabel') },
          { icon: 'bowl-outline', color: colors.teal[500], value: lastFed, label: t('lastFed') },
          { icon: null, color: colors.violet[500], value: nextVaccine ? formatDueDate(nextVaccine.dueDate, language) : t('noneYet'), label: t('nextVaccine'), isIonicons: true },
        ].map((s, i) => (
          <Card key={i} style={[styles.statCard, { backgroundColor: colors.card }]}>
            {s.isIonicons
              ? <Ionicons name="medical-outline" size={22} color={s.color} />
              : <MaterialCommunityIcons name={s.icon as any} size={22} color={s.color} />}
            <Typography style={[styles.statValue, { color: s.color }]}>{s.value}</Typography>
            <Typography variant="caption" style={{ color: colors.subtext }}>{s.label}</Typography>
          </Card>
        ))}
      </View>

      {/* Today's Checklist */}
      {dailyChecklist.length > 0 && (
        <Card style={[styles.sectionCard, { backgroundColor: colors.card }]}>
          <View style={styles.sectionHeader}>
            <Typography variant="heading" style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
              {t('today')}
            </Typography>
            <Typography variant="caption" style={{ color: colors.primary[500], fontWeight: '700' }}>
              {dailyChecklist.filter((c) => c.done).length} / {dailyChecklist.length}
            </Typography>
          </View>
          {dailyChecklist.map((item, idx) => (
            <Pressable
              key={item.id}
              onPress={item.onPress}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.done }}
              accessibilityLabel={item.label}
              style={[
                styles.checkRow,
                {
                  borderBottomColor: colors.border,
                  borderBottomWidth: idx < dailyChecklist.length - 1 ? 1 : 0,
                },
              ]}
            >
              <Ionicons
                name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
                size={22}
                color={item.done ? colors.success : colors.neutral[300]}
              />
              <Typography
                style={{
                  marginLeft: 10,
                  flex: 1,
                  color: item.done ? colors.subtext : colors.text,
                  textDecorationLine: item.done ? 'line-through' : 'none',
                }}
              >
                {item.label}
              </Typography>
            </Pressable>
          ))}
        </Card>
      )}

      {/* Nutrition */}
      <Card style={[styles.sectionCard, { backgroundColor: colors.card }]}>
        <Typography variant="heading" style={[styles.sectionTitle, { color: colors.text }]}>{t('todaysNutrition')}</Typography>
        <View style={styles.nutritionRow}>
          <View style={styles.nutritionInfo}>
            <Typography style={[styles.nutritionLabel, { color: colors.text }]}>{t('food')}</Typography>
            <Typography variant="caption" style={{ color: colors.subtext }}>{todaysFood} / {foodTarget}g</Typography>
          </View>
          <ProgressBar progress={foodProgress} style={styles.progressBar} />
        </View>
        <View style={styles.nutritionRow}>
          <View style={styles.nutritionInfo}>
            <Typography style={[styles.nutritionLabel, { color: colors.text }]}>{t('water')}</Typography>
            <Typography variant="caption" style={{ color: colors.subtext }}>{todaysWater} / {waterTarget} {t('servings')}</Typography>
          </View>
          <ProgressBar progress={waterProgress} style={styles.progressBar} color={colors.teal[500]} />
        </View>
        <View style={styles.actionRow}>
          <Button title={`+ ${t('food')}`} variant="primary" style={styles.actionBtn} onPress={() => setFoodModalVisible(true)} accessibilityLabel={t('logFood')} />
          <View style={{ width: 12 }} />
          <Button title={`+ ${t('water')}`} variant="secondary" style={styles.actionBtn} onPress={handleAddWater} accessibilityLabel={t('water')} />
        </View>
      </Card>

      {/* Grouped shortcuts */}
      {quickGroups.map((group) => (
        <View key={group.title} style={{ paddingHorizontal: styling.spacing[16] }}>
          <Typography variant="caption" style={[styles.groupLabel, { color: colors.subtext }]} accessibilityRole="header">{group.title}</Typography>
          {group.rows.map((row, ri) => (
            <View key={ri} style={styles.quickRow}>
              {row.map((item) => (
                <Pressable key={item.screen} style={[styles.quickBtn, isDark ? styling.shadowDark : styling.shadow, { backgroundColor: colors.card }]}
                  onPress={() => navigation.navigate(item.screen as any, item.noParam ? undefined : { petId })}
                  accessibilityRole="button" accessibilityLabel={item.label}>
                  <View style={[styles.quickIcon, { backgroundColor: `${item.color}1F` }]}>
                    <Ionicons name={item.icon as any} size={20} color={item.color} />
                  </View>
                  <Typography variant="caption" style={{ color: colors.text, fontWeight: '600', marginTop: 8, textAlign: 'center', fontSize: 11 }} numberOfLines={2}>{item.label}</Typography>
                </Pressable>
              ))}
              {Array.from({ length: Math.max(0, 4 - row.length) }).map((_, k) => <View key={`pad-${k}`} style={{ flex: 1 }} />)}
            </View>
          ))}
        </View>
      ))}

      {/* Weight log quick entry */}
      <Card style={[styles.sectionCard, { backgroundColor: colors.card }]}>
        <View style={styles.sectionHeader}>
          <Typography variant="heading" style={[styles.sectionTitle, { color: colors.text }]}>{t('weightHistory')}</Typography>
          <Pressable onPress={() => navigation.navigate('WeightHistory', { petId })} accessibilityRole="button">
            <Typography style={{ color: colors.accent[500], fontSize: 13 }}>{t('viewAll')}</Typography>
          </Pressable>
        </View>
        <Button title={t('logWeightBtn')} variant="secondary" onPress={() => setWeightModalVisible(true)} accessibilityLabel={t('weightLog')} />
      </Card>

      {/* Vet info */}
      {(pet.vet?.name || pet.vet?.clinic) ? (
        <Card style={[styles.sectionCard, { backgroundColor: colors.card }]}>
          <Typography variant="heading" style={[styles.sectionTitle, { color: colors.text }]}>{t('vetInfo')}</Typography>
          {pet.vet.name ? <Typography style={{ color: colors.text, fontWeight: '600' }}>{pet.vet.name}</Typography> : null}
          {pet.vet.clinic ? <Typography variant="caption" style={{ color: colors.subtext }}>{pet.vet.clinic}</Typography> : null}
          {pet.vet.phone ? (
            <Pressable onPress={callVet} style={styles.callRow} accessibilityRole="button">
              <Ionicons name="call-outline" size={16} color={colors.primary[500]} />
              <Typography style={{ color: colors.primary[500], marginLeft: 6 }}>{pet.vet.phone}</Typography>
            </Pressable>
          ) : null}
        </Card>
      ) : null}

      {/* Health Calendar */}
      <Card style={[styles.sectionCard, { backgroundColor: colors.card }]}>
        <View style={styles.sectionHeader}>
          <Typography variant="heading" style={[styles.sectionTitle, { color: colors.text }]}>{t('healthCalendar')}</Typography>
          <Pressable onPress={() => navigation.navigate('AddEditHealthEvent', { petId })} accessibilityRole="button" accessibilityLabel={t('addHealthEvent')}>
            <Ionicons name="add-circle-outline" size={24} color={colors.accent[500]} />
          </Pressable>
        </View>
        {pet.healthEvents.length === 0 ? (
          <Typography variant="caption" style={{ textAlign: 'center', marginVertical: 16, color: colors.subtext }}>{t('noEvents')}</Typography>
        ) : recentEvents.map((event) => (
          <Pressable key={event.id} style={[styles.eventItem, { borderBottomColor: colors.border }]}
            onPress={() => navigation.navigate('AddEditHealthEvent', { petId, eventId: event.id })}
            onLongPress={() => handleLongPressEvent(event.id, event.title)}
            accessibilityRole="button"
            accessibilityLabel={`${event.title}, ${formatLocalizedDate(event.date, 'MMM d, yyyy', language)}`}>
            <View style={[styles.eventIcon, { backgroundColor: event.type === 'vaccine' ? colors.primary[100] : colors.neutral[100] }]}>
              <Ionicons name={event.type === 'vaccine' ? 'medical' : 'calendar'} size={20} color={event.type === 'vaccine' ? colors.primary[700] : colors.neutral[500]} />
            </View>
            <View style={styles.eventDetails}>
              <Typography style={{ fontWeight: '600', color: colors.text }}>{event.title}</Typography>
              <Typography variant="caption" style={{ color: colors.subtext }}>{formatLocalizedDate(event.date, 'MMM d, yyyy', language)}</Typography>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.neutral[300]} />
          </Pressable>
        ))}
      </Card>

      <View style={{ height: 40 }} />

      {/* Food modal */}
      <PetPhotoSheet
        visible={photoSheetVisible}
        petId={petId}
        hasPhoto={Boolean(pet.avatarUri)}
        onClose={() => setPhotoSheetVisible(false)}
        onChange={(uri) => {
          const old = pet.avatarUri;
          updatePet(petId, { avatarUri: uri });
          if (old && old !== uri) forgetPetPhoto(old).catch(() => {});
        }}
      />

      <Modal visible={foodModalVisible} transparent animationType="fade" onRequestClose={() => { Keyboard.dismiss(); setFoodModalVisible(false); setFoodAmount(''); }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Typography variant="heading" style={{ marginBottom: 16, color: colors.text }}>{t('logFood')}</Typography>
            {foodPresets.length > 0 && (
              <>
                <Typography variant="caption" style={[styles.groupLabel, { color: colors.subtext, marginTop: 0 }]}>{t('quickAmounts')}</Typography>
                <View style={styles.presetRow}>
                  {foodPresets.map((g) => (
                    <Pressable key={g} onPress={() => logPresetFood(g)} accessibilityRole="button" accessibilityLabel={`${g} g`}
                      style={[styles.presetChip, { backgroundColor: colors.primary[100], borderColor: colors.border }]}>
                      <Typography style={{ color: colors.primary[700], fontWeight: '700' }}>{g} g</Typography>
                      {g === lastFoodAmount && (
                        <Typography variant="caption" style={{ color: colors.subtext, fontSize: 10 }}>{t('lastAmount')}</Typography>
                      )}
                    </Pressable>
                  ))}
                </View>
              </>
            )}
            <TextInput label={t('amountGrams')} keyboardType="numeric" value={foodAmount} onChangeText={setFoodAmount} placeholder={t('customAmount')} accessibilityLabel={t('amountGrams')} />
            <View style={[styles.actionRow, { marginTop: 16 }]}>
              <Button title={t('cancel')} variant="secondary" style={styles.actionBtn} onPress={() => { Keyboard.dismiss(); setFoodModalVisible(false); setFoodAmount(''); }} />
              <View style={{ width: 12 }} />
              <Button title={t('save')} style={styles.actionBtn} onPress={handleAddFood} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Weight modal */}
      <Modal visible={weightModalVisible} transparent animationType="fade" onRequestClose={() => { Keyboard.dismiss(); setWeightModalVisible(false); setWeightInput(''); }}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Typography variant="heading" style={{ marginBottom: 16, color: colors.text }}>{t('weightLog')}</Typography>
            <TextInput label={t('weightKg')} keyboardType="numeric" value={weightInput} onChangeText={setWeightInput} placeholder={fill(t('phEg'), { x: '32.5' })} autoFocus />
            <View style={[styles.actionRow, { marginTop: 16 }]}>
              <Button title={t('cancel')} variant="secondary" style={styles.actionBtn} onPress={() => { Keyboard.dismiss(); setWeightModalVisible(false); setWeightInput(''); }} />
              <View style={{ width: 12 }} />
              <Button title={t('save')} style={styles.actionBtn} onPress={handleAddWeight} />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  missingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  hero: { flexDirection: 'row', alignItems: 'center', margin: styling.spacing[16], marginBottom: styling.spacing[16], padding: 20, borderRadius: styling.radius.lg, gap: 16 },
  heroAvatarRing: { padding: 3, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.3)' },
  heroCameraBadge: { position: 'absolute', right: 0, bottom: 0, width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff' },
  petName: { fontSize: 28, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.5, marginBottom: 2 },
  heroSub: { color: 'rgba(255,255,255,0.92)', fontSize: 15 },
  heroAge: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 4 },
  statsRow: { flexDirection: 'row', paddingHorizontal: styling.spacing[16], justifyContent: 'space-between', marginBottom: styling.spacing[16] },
  statCard: { flex: 1, marginHorizontal: 4, alignItems: 'center', padding: styling.spacing[12], marginBottom: 0 },
  statValue: { fontWeight: '700', fontSize: 16, marginTop: 6, marginBottom: 2 },
  sectionCard: { marginHorizontal: styling.spacing[16], marginBottom: styling.spacing[16] },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: styling.spacing[12] },
  sectionTitle: { fontSize: 17, marginBottom: styling.spacing[12] },
  nutritionRow: { marginBottom: styling.spacing[12] },
  nutritionInfo: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  nutritionLabel: { fontWeight: '600' },
  progressBar: { height: 8 },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: styling.spacing[8] },
  actionBtn: { flex: 1, paddingVertical: 12 },
  quickRow: { flexDirection: 'row', marginBottom: styling.spacing[12], gap: 8 },
  groupLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.6, marginTop: 4, marginBottom: 8 },
  presetRow: { flexDirection: 'row', gap: 8, marginBottom: 16, flexWrap: 'wrap' },
  presetChip: { minWidth: 76, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  quickBtn: { flex: 1, alignItems: 'center', paddingVertical: 14, paddingHorizontal: 6, borderRadius: styling.radius.lg },
  quickIcon: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  callRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  eventItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1 },
  eventIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  eventDetails: { flex: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  modalContent: { padding: 24, borderRadius: styling.borderRadius },
  checkRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10 },
});
