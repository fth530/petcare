import React, { useState, useMemo, useCallback } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Modal, Alert, Keyboard, Linking } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { PeekingPet } from '../components/PetArt';
import { usePetTone, useTones } from '../hooks/usePetTone';
import { ProgressBar } from '../components/ProgressBar';
import { Button } from '../components/Button';
import { TextInput } from '../components/TextInput';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { Ionicons } from '@expo/vector-icons';
import { parseISO } from 'date-fns';
import { FOOD_MAX_GRAMS, HEALTH_EVENTS_DISPLAY_LIMIT } from '../constants';
import { formatAge, formatDueDate, formatLocalizedDate } from '../utils/dateUtils';
import { isCareTaskDue, isMedicationDue, vaccineDueDate } from '../utils/todayItems';
import { useFeedingGuard } from '../hooks/useFeedingGuard';
import { shareHealthSummary } from '../services/ExportService';
import { parseDecimal } from '../utils/numbers';
import { foodTargetFor } from '../utils/foodTarget';
import { nameSize, withAppFont } from '../theme/fonts';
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
  const { colors } = useTheme();
  const tone = usePetTone(petId);
  const tones = useTones();
  // The name moves into the header once the big one has scrolled away.
  const [nameInHeader, setNameInHeader] = useState(false);
  const { t, language } = useTranslation();

  const [foodModalVisible, setFoodModalVisible] = useState(false);
  const [weightModalVisible, setWeightModalVisible] = useState(false);
  const [foodAmount, setFoodAmount] = useState('');
  const [weightInput, setWeightInput] = useState('');

  React.useLayoutEffect(() => {
    if (!pet) return;
    navigation.setOptions({
      title: nameInHeader ? pet.name : '',
      headerStyle: { backgroundColor: tone.bg },
      headerTintColor: tone.ink,
      headerTitleStyle: { ...withAppFont({ fontWeight: '600' }, language), fontSize: 19, color: tone.ink },
      headerRight: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 8 }}>
          <Pressable onPress={() => shareHealthSummary(pet).catch(() => {})} accessibilityRole="button" accessibilityLabel={t('shareProfile')} style={styles.headerAction}>
            <Ionicons name="share-outline" size={23} color={tone.ink} />
          </Pressable>
          <Pressable onPress={() => navigation.navigate('AddEditPet', { petId })} accessibilityRole="button" accessibilityLabel={t('edit')} style={styles.headerAction}>
            <Typography style={{ color: tone.ink, fontWeight: '600', fontSize: 16 }}>{t('edit')}</Typography>
          </Pressable>
        </View>
      ),
    });
  }, [navigation, petId, pet, tone, nameInHeader, language, t]);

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

  type QuickItem = { icon: string; label: string; screen: string; noParam?: boolean };
  const quickGroups: { title: string; tint: string; ink: string; items: QuickItem[] }[] = [
    { title: t('groupHealth'), tint: tones[3].bg, ink: tones[3].ink, items: [
      { icon: 'shield-checkmark-outline', label: t('vaccinePlan'), screen: 'VaccinePlan' },
      { icon: 'medkit-outline', label: t('medications'), screen: 'Medications' },
      { icon: 'id-card-outline', label: t('petPassport'), screen: 'PetPassport' },
      { icon: 'pulse-outline', label: t('symptoms'), screen: 'Symptoms' },
      { icon: 'map-outline', label: t('vetMap'), screen: 'VetMap', noParam: true },
      { icon: 'umbrella-outline', label: t('insurance'), screen: 'Insurance', noParam: true },
      { icon: 'warning-outline', label: t('toxicGuide'), screen: 'ToxicGuide' },
      { icon: 'qr-code-outline', label: t('shareCard'), screen: 'PetShare' },
    ] },
    { title: t('groupDailyCare'), tint: tones[2].bg, ink: tones[2].ink, items: [
      { icon: 'checkmark-circle-outline', label: t('careSchedule'), screen: 'CareSchedule' },
      { icon: 'walk-outline', label: t('activities'), screen: 'ActivityLog' },
      { icon: 'cut-outline', label: t('grooming'), screen: 'Grooming' },
      { icon: 'nutrition-outline', label: t('nutritionAnalysis'), screen: 'Nutrition' },
    ] },
    { title: t('groupTools'), tint: tones[0].bg, ink: tones[0].ink, items: [
      { icon: 'trending-up-outline', label: t('weightHistory'), screen: 'WeightHistory' },
      { icon: 'bar-chart-outline', label: t('stats'), screen: 'Statistics' },
      { icon: 'calendar-outline', label: t('calendar'), screen: 'Calendar' },
      { icon: 'wallet-outline', label: t('budget'), screen: 'Budget' },
      { icon: 'images-outline', label: t('photos'), screen: 'PhotoAlbum' },
      { icon: 'sparkles-outline', label: t('aiAdvice'), screen: 'AIAdvice' },
      { icon: 'cube-outline', label: t('stockTitle'), screen: 'Supplies' },
    ] },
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
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      showsVerticalScrollIndicator={false}
      scrollEventThrottle={32}
      onScroll={(e) => {
        const past = e.nativeEvent.contentOffset.y > 64;
        if (past !== nameInHeader) setNameInHeader(past);
      }}
    >
      {/* The pet, on its own colour, looking over the page below */}
      <View style={[styles.hero, { backgroundColor: tone.bg }]}>
        {/* Keeps the colour going when the page is pulled down. */}
        <View style={[styles.heroOverscroll, { backgroundColor: tone.bg }]} />
        <Typography variant="heading" style={[styles.petName, nameSize(pet.name, 48), { color: tone.ink }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
          {pet.name}
        </Typography>
        <Typography style={[styles.heroSub, { color: tone.ink }]}>{[pet.breed, `${pet.weightKg} kg`].filter(Boolean).join(' · ')}</Typography>
        {age && <Typography style={[styles.heroSub, { color: tone.ink }]}>{age}</Typography>}
        {/* Top edge of the page below: the shelf the pet leans on. */}
        <View style={[styles.heroShelf, { backgroundColor: colors.background }]} />
        <View style={styles.heroArt}>
          <Pressable
            onPress={() => setPhotoSheetVisible(true)}
            style={({ pressed }) => [styles.photoBtn, { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={pet.avatarUri ? t('tapToChangePhoto') : t('photoAdd')}
            testID="profile-photo"
          >
            <Ionicons name="camera-outline" size={22} color={colors.text} />
          </Pressable>
          <PeekingPet pet={pet} size={236} hopKey={`${todaysFood}-${todaysWater}`} />
        </View>
      </View>

      <View style={[styles.sheet, { backgroundColor: colors.background }]}>
      {/* Key facts */}
      <View style={styles.statsRow}>
        {[
          { value: `${pet.weightKg} kg`, label: t('weightLabel') },
          { value: lastFed, label: t('lastFed') },
          { value: nextVaccine ? formatDueDate(nextVaccine.dueDate, language) : t('noneYet'), label: t('nextVaccine') },
        ].map((s, i) => (
          <View key={s.label} style={[styles.stat, i === 2 && { flex: 1.35 }, i > 0 && { borderLeftWidth: 1, borderLeftColor: colors.neutral[200] }]}>
            <Typography style={[styles.statValue, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{s.value}</Typography>
            <Typography variant="caption" numberOfLines={1}>{s.label}</Typography>
          </View>
        ))}
      </View>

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

      {/* Today's Checklist */}
      {dailyChecklist.length > 0 && (
        <Card style={[styles.sectionCard, { backgroundColor: colors.card }]}>
          <View style={styles.sectionHeader}>
            <Typography variant="heading" style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
              {t('today')}
            </Typography>
            <Typography variant="caption" style={{ color: colors.subtext, fontWeight: '600' }}>
              {dailyChecklist.filter((c) => c.done).length} / {dailyChecklist.length}
            </Typography>
          </View>
          {dailyChecklist.map((item) => (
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
                  borderBottomWidth: 0,
                },
              ]}
            >
              <Ionicons
                name={item.done ? 'checkmark-circle' : 'ellipse-outline'}
                size={28}
                color={item.done ? colors.success : colors.neutral[300]}
              />
              <Typography
                style={{
                  marginLeft: 12, fontSize: 16,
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

      {/* Grouped shortcuts: one colour per group */}
      {quickGroups.map((group) => (
        <View key={group.title} style={styles.group}>
          <Typography variant="heading" style={styles.groupTitle} accessibilityRole="header">{group.title}</Typography>
          <View style={styles.quickGrid}>
            {group.items.map((item) => (
              <Pressable key={item.screen} style={({ pressed }) => [styles.quickBtn, { opacity: pressed ? 0.6 : 1 }]}
                onPress={() => navigation.navigate(item.screen as any, item.noParam ? undefined : { petId })}
                accessibilityRole="button" accessibilityLabel={item.label}>
                <View style={[styles.quickIcon, { backgroundColor: group.tint }]}>
                  <Ionicons name={item.icon as any} size={25} color={group.ink} />
                </View>
                <Typography style={[styles.quickLabel, { color: colors.text }]} numberOfLines={2}>{item.label}</Typography>
              </Pressable>
            ))}
          </View>
        </View>
      ))}

      {/* Weight log quick entry */}
      <Card style={[styles.sectionCard, { backgroundColor: colors.card }]}>
        <View style={styles.sectionHeader}>
          <Typography variant="heading" style={[styles.sectionTitle, { color: colors.text }]}>{t('weightHistory')}</Typography>
          <Pressable onPress={() => navigation.navigate('WeightHistory', { petId })} accessibilityRole="button">
            <Typography style={{ color: colors.accent[500], fontWeight: '500' }}>{t('viewAll')}</Typography>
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
            <View style={[styles.eventIcon, { backgroundColor: event.type === 'vaccine' ? tones[3].bg : tones[0].bg }]}>
              <Ionicons name={event.type === 'vaccine' ? 'medical' : 'calendar'} size={20} color={event.type === 'vaccine' ? tones[3].ink : tones[0].ink} />
            </View>
            <View style={styles.eventDetails}>
              <Typography style={{ fontWeight: '600', color: colors.text }}>{event.title}</Typography>
              <Typography variant="caption" style={{ color: colors.subtext }}>{formatLocalizedDate(event.date, 'MMM d, yyyy', language)}</Typography>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.neutral[300]} />
          </Pressable>
        ))}
      </Card>

      <View style={{ height: 32 }} />
      </View>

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
                      style={[styles.presetChip, { backgroundColor: colors.soft, borderColor: colors.soft }]}>
                      <Typography style={{ color: colors.text, fontWeight: '600' }}>{g} g</Typography>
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
  headerAction: { minWidth: 44, minHeight: 44, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  hero: { paddingHorizontal: 24, paddingTop: 4, zIndex: 1 },
  heroShelf: { position: 'absolute', left: 0, right: 0, bottom: -1, height: 30, borderTopLeftRadius: styling.radius.xl, borderTopRightRadius: styling.radius.xl },
  heroOverscroll: { position: 'absolute', left: 0, right: 0, top: -600, height: 600 },
  petName: { fontWeight: '700', letterSpacing: -1.2 },
  heroSub: { fontSize: 17, lineHeight: 25, opacity: 0.85 },
  heroArt: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', height: 216, marginTop: -8, paddingBottom: 30 },
  photoBtn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', marginBottom: 56 },
  sheet: { paddingTop: 28 },
  statsRow: { flexDirection: 'row', paddingHorizontal: 20, marginBottom: 28 },
  stat: { flex: 1, paddingHorizontal: 10 },
  statValue: { fontWeight: '600', fontSize: 17, lineHeight: 24, marginBottom: 2 },
  sectionCard: { marginHorizontal: 20, marginBottom: 20, padding: 22 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: styling.spacing[12] },
  sectionTitle: { fontSize: 20, fontWeight: '600', marginBottom: 14 },
  nutritionRow: { marginBottom: 18 },
  nutritionInfo: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  nutritionLabel: { fontWeight: '600' },
  progressBar: { height: 12 },
  actionRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: styling.spacing[8] },
  actionBtn: { flex: 1, paddingVertical: 12 },
  group: { paddingHorizontal: 20, marginTop: 10, marginBottom: 18 },
  groupTitle: { fontSize: 20, fontWeight: '600', marginBottom: 14 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
  groupLabel: { fontSize: 14, marginBottom: 8 },
  presetRow: { flexDirection: 'row', gap: 8, marginBottom: 16, flexWrap: 'wrap' },
  presetChip: { minWidth: 76, paddingVertical: 10, paddingHorizontal: 14, borderRadius: 14, borderWidth: 1, alignItems: 'center' },
  quickBtn: { width: '25%', alignItems: 'center', paddingHorizontal: 4 },
  quickIcon: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontSize: 13, lineHeight: 17, textAlign: 'center', marginTop: 8 },
  callRow: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  eventItem: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 0 },
  eventIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', marginRight: 12 },
  eventDetails: { flex: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 },
  modalContent: { padding: 24, borderRadius: styling.radius.lg },
  checkRow: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
});
