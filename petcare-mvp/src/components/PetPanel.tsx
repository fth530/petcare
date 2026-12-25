import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { addDays, differenceInDays, isAfter, parseISO } from 'date-fns';
import { Typography } from './Typography';
import { ProgressBar } from './ProgressBar';
import { PeekingPet } from './PetArt';
import { styling } from '../theme';
import { nameSize } from '../theme/fonts';
import { useTheme } from '../context/ThemeContext';
import { usePetTone } from '../hooks/usePetTone';
import { useTranslation } from '../i18n';
import { Pet } from '../types/PetCare';
import { formatAge, formatDueDate } from '../utils/dateUtils';
import { foodTargetFor } from '../utils/foodTarget';

interface PetPanelProps {
  pet: Pet;
  width: number;
  /** Today as YYYY-MM-DD. */
  today: string;
  onPress: (petId: string) => void;
}

/** A pet's panel on the home screen: its own colour, the pet over the shelf, today's intake on it. */
export const PetPanel: React.FC<PetPanelProps> = React.memo(({ pet, width, today, onPress }) => {
  const { colors } = useTheme();
  const tone = usePetTone(pet.id);
  const { t, language } = useTranslation();

  const foodTarget = foodTargetFor(pet);
  const waterTarget = pet.waterTargetServings || 4;
  const food = pet.foodLogs.filter((l) => l.date.startsWith(today)).reduce((s, l) => s + l.amountGrams, 0);
  const water = pet.waterLogs.filter((l) => l.date.startsWith(today)).reduce((s, l) => s + l.servings, 0);

  const now = new Date();
  const overdueTasks = (pet.careTasks ?? []).filter(
    (task) => !task.lastDone || differenceInDays(addDays(parseISO(task.lastDone), task.frequencyDays), now) <= 0
  ).length;
  const nextEvent = pet.healthEvents
    .filter((e) => e.status !== 'not_needed')
    .map((e) => ({ title: e.title, due: e.nextDueDate ?? e.date }))
    .filter((e) => isAfter(parseISO(e.due), now))
    .sort((a, b) => parseISO(a.due).getTime() - parseISO(b.due).getTime())[0];

  const age = pet.dateOfBirth ? formatAge(pet.dateOfBirth, t) : null;
  const artSize = Math.min(width * 0.64, 230);

  const meters = [
    { key: 'food', icon: 'restaurant' as const, label: t('food'), value: `${food}/${foodTarget} g`, progress: Math.min(food / foodTarget, 1), color: colors.primary[500] },
    { key: 'water', icon: 'water' as const, label: t('water'), value: `${water}/${waterTarget}`, progress: Math.min(water / waterTarget, 1), color: colors.teal[500] },
  ];

  return (
    <Pressable
      onPress={() => onPress(pet.id)}
      style={({ pressed }) => [styles.panel, { width, backgroundColor: tone.bg, transform: [{ scale: pressed ? 0.98 : 1 }] }]}
      accessibilityRole="button"
      accessibilityLabel={[pet.name, pet.breed || t(pet.type), age].filter(Boolean).join(', ')}
    >
      <View style={styles.top}>
        <Typography style={[styles.name, nameSize(pet.name, 40), { color: tone.ink }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
          {pet.name}
        </Typography>
        <Typography style={[styles.meta, { color: tone.ink }]} numberOfLines={1}>{pet.breed || t(pet.type)}</Typography>
        {age ? <Typography style={[styles.meta, { color: tone.ink }]}>{age}</Typography> : null}
        {pet.weightKg > 0 ? <Typography style={[styles.meta, { color: tone.ink }]}>{pet.weightKg} kg</Typography> : null}
      </View>

      <View style={[styles.artRow, { height: artSize * 0.66 }]}>
        <PeekingPet pet={pet} size={artSize} hopKey={`${food}-${water}`} />
      </View>

      <View style={[styles.shelf, { backgroundColor: colors.card }]}>
        <View style={styles.meters}>
          {meters.map((m) => (
            <View key={m.key} style={{ flex: 1 }}>
              <View style={styles.meterLabel}>
                <Ionicons name={m.icon} size={15} color={m.color} />
                <Typography variant="caption">{m.label}</Typography>
              </View>
              <Typography style={[styles.meterValue, { color: colors.text }]} numberOfLines={1} adjustsFontSizeToFit>{m.value}</Typography>
              <ProgressBar progress={m.progress} color={m.color} style={styles.meterBar} />
            </View>
          ))}
        </View>
        {nextEvent || overdueTasks > 0 ? (
          <View style={styles.notes}>
            {nextEvent ? (
              <View style={styles.note}>
                <Ionicons name="calendar-outline" size={16} color={colors.subtext} />
                <Typography variant="caption" style={{ flex: 1 }} numberOfLines={1}>
                  {nextEvent.title}, {formatDueDate(nextEvent.due, language)}
                </Typography>
              </View>
            ) : null}
            {overdueTasks > 0 ? (
              <View style={styles.note}>
                <Ionicons name="alert-circle-outline" size={16} color={colors.warning} />
                <Typography variant="caption" style={{ flex: 1, color: colors.warning, fontWeight: '500' }} numberOfLines={1}>
                  {overdueTasks} {t('careDue')}
                </Typography>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});
PetPanel.displayName = 'PetPanel';

const styles = StyleSheet.create({
  panel: { borderRadius: styling.radius.xl + 4, padding: 10, justifyContent: 'space-between', overflow: 'hidden' },
  top: { paddingHorizontal: 16, paddingTop: 16 },
  name: { fontWeight: '700', letterSpacing: -1 },
  meta: { fontSize: 16, lineHeight: 23, opacity: 0.85 },
  // The pet is taller than its row, so its head rises beside the text above it.
  artRow: { alignItems: 'flex-end', justifyContent: 'flex-end', marginTop: -18, zIndex: 1 },
  shelf: { borderRadius: 30, paddingHorizontal: 20, paddingTop: 34, paddingBottom: 20 },
  meters: { flexDirection: 'row', gap: 22 },
  meterLabel: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  meterValue: { fontSize: 19, lineHeight: 26, fontWeight: '600', marginTop: 4, marginBottom: 8 },
  meterBar: { height: 8 },
  notes: { marginTop: 16, gap: 6 },
  note: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
