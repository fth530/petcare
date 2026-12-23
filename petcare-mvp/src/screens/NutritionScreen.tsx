import React, { useMemo } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { Pet } from '../types/PetCare';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { ProgressBar } from '../components/ProgressBar';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { fill } from '../i18n/translate';
import { breedTipKey } from '../utils/breedTips';
import { averageDailyIntake, intakeShare } from '../utils/todayItems';

type Props = NativeStackScreenProps<RootStackParamList, 'Nutrition'>;

const KCAL_PER_GRAM = 3.5;

function calcRER(weightKg: number): number {
  return 70 * Math.pow(weightKg, 0.75);
}

function calcDER(pet: Pet): number {
  const rer = calcRER(pet.weightKg);
  if (pet.type === 'cat') return rer * 1.2;
  return rer * 1.6;
}

export const NutritionScreen: React.FC<Props> = ({ route }) => {
  const { petId } = route.params;
  const pet = usePetStore((s) => s.pets.find((p) => p.id === petId));
  const { colors } = useTheme();
  const { t } = useTranslation();

  const dailyCalories = useMemo(() => (pet ? Math.round(calcDER(pet)) : 0), [pet]);
  const recommendedGrams = useMemo(() => Math.round(dailyCalories / KCAL_PER_GRAM), [dailyCalories]);

  const avgIntake7d = useMemo(() => (pet ? averageDailyIntake(pet.foodLogs) : 0), [pet]);

  // Share of the recommended amount, 0–1. It used to be divided by 1.5 again, so 350 g of 352 g
  // drew a bar about two thirds full. Going over the target shows in the colour and the note.
  const intakeProgress = useMemo(() => intakeShare(avgIntake7d, recommendedGrams), [avgIntake7d, recommendedGrams]);

  const breedTip = useMemo(() => (pet ? t(breedTipKey(pet.breed)) : ''), [pet, t]);

  const waterMin = useMemo(() => (pet ? Math.round(pet.weightKg * 30) : 0), [pet?.weightKg]);
  const waterMax = useMemo(() => (pet ? Math.round(pet.weightKg * 50) : 0), [pet?.weightKg]);

  if (!pet) return null;

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      {/* Calorie summary */}
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="flame-outline" size={24} color={colors.accent[500]} />
          <Typography variant="heading" style={[styles.cardTitle, { color: colors.text }]}>{t('dailyCalories')}</Typography>
        </View>
        <Typography style={{ fontSize: 40, fontWeight: 'bold', color: colors.primary[500], textAlign: 'center', marginVertical: 8 }}>
          {dailyCalories}
        </Typography>
        <Typography variant="caption" style={{ textAlign: 'center', color: colors.subtext }}>{t('calorieKcal')}</Typography>
      </Card>

      {/* Recommended food */}
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="restaurant-outline" size={24} color={colors.success} />
          <Typography variant="heading" style={[styles.cardTitle, { color: colors.text }]}>{t('recommendedFood')}</Typography>
        </View>
        <Typography style={{ fontSize: 28, fontWeight: '700', color: colors.text, textAlign: 'center', marginVertical: 8 }}>
          {fill(t('gramsPerDay'), { n: recommendedGrams })}
        </Typography>
        <Typography variant="caption" style={{ textAlign: 'center', color: colors.subtext }}>
          {fill(t('kcalAverage'), { n: KCAL_PER_GRAM })}
        </Typography>
      </Card>

      {/* Avg intake vs recommended */}
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="bar-chart-outline" size={24} color={colors.primary[500]} />
          <Typography variant="heading" style={[styles.cardTitle, { color: colors.text }]}>{t('currentIntake')}</Typography>
        </View>
        <View style={styles.progressRow}>
          <Typography style={{ color: colors.text, fontWeight: '600' }}>{avgIntake7d}g</Typography>
          <Typography variant="caption" style={{ color: colors.subtext }}>{fill(t('recommendedOf'), { n: recommendedGrams })}</Typography>
        </View>
        <ProgressBar
          progress={intakeProgress}
          color={avgIntake7d > recommendedGrams * 1.1 ? colors.error : avgIntake7d < recommendedGrams * 0.8 ? colors.warning : colors.success}
          style={{ marginTop: 8 }}
        />
        {avgIntake7d > recommendedGrams * 1.1 && (
          <Typography variant="caption" style={{ color: colors.error, marginTop: 6 }}>
            ⚠️ {t('intakeAbove')}
          </Typography>
        )}
        {avgIntake7d < recommendedGrams * 0.8 && avgIntake7d > 0 && (
          <Typography variant="caption" style={{ color: colors.warning, marginTop: 6 }}>
            ⚠️ {t('intakeBelow')}
          </Typography>
        )}
        {avgIntake7d === 0 && (
          <Typography variant="caption" style={{ color: colors.subtext, marginTop: 6 }}>
            {t('noFoodLogs7d')}
          </Typography>
        )}
      </Card>

      {/* Water recommendation */}
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="water-outline" size={24} color={colors.primary[500]} />
          <Typography variant="heading" style={[styles.cardTitle, { color: colors.text }]}>{t('dailyWaterIntake')}</Typography>
        </View>
        <Typography style={{ fontSize: 24, fontWeight: '700', color: colors.primary[500], textAlign: 'center', marginVertical: 8 }}>
          {fill(t('mlPerDay'), { min: waterMin, max: waterMax })}
        </Typography>
        <Typography variant="caption" style={{ textAlign: 'center', color: colors.subtext }}>
          {fill(t('waterPerKg'), { n: pet.weightKg })}
        </Typography>
      </Card>

      {/* Breed tip */}
      <Card style={[styles.card, { backgroundColor: colors.card }]}>
        <View style={styles.cardHeader}>
          <Ionicons name="bulb-outline" size={24} color={colors.accent[500]} />
          <Typography variant="heading" style={[styles.cardTitle, { color: colors.text }]}>{t('nutritionTip')}</Typography>
        </View>
        <Typography style={{ color: colors.text, lineHeight: 22 }}>{breedTip}</Typography>
        <Typography variant="caption" style={{ color: colors.subtext, marginTop: 6 }}>
          {t('breed')}: {pet.breed}
        </Typography>
      </Card>

      <View style={{ height: 32 }} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  card: { marginBottom: 16, padding: 16 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  cardTitle: { fontSize: 16, marginLeft: 8 },
  progressRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
