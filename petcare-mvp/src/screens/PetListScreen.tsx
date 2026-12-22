import React, { useCallback, useMemo, useState, useRef, useEffect } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  Pressable,
  ListRenderItem,
  TextInput,
  Animated,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { addDays, differenceInDays, isAfter, parseISO } from 'date-fns';
import * as Haptics from 'expo-haptics';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Avatar } from '../components/Avatar';
import { Button } from '../components/Button';
import { ProgressBar } from '../components/ProgressBar';
import { heroGradient, styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { Pet } from '../types/PetCare';
import { formatAge, formatDueDate, formatLocalizedDate } from '../utils/dateUtils';
import { TodayCard } from '../components/TodayCard';
import { useFeedingGuard } from '../hooks/useFeedingGuard';

type Props = NativeStackScreenProps<RootStackParamList, 'PetList'>;
type Filter = 'all' | 'dog' | 'cat' | 'other';

const FadeInView: React.FC<{ delay: number; children: React.ReactNode }> = ({ delay, children }) => {
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(opacity, { toValue: 1, duration: 320, delay, useNativeDriver: true }).start();
  }, [delay, opacity]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
};

export const PetListScreen: React.FC<Props> = ({ navigation }) => {
  const pets = usePetStore((state) => state.pets);
  const supplies = usePetStore((state) => state.supplies);
  const feedingGuard = useFeedingGuard();
  const { colors, isDark } = useTheme();
  const { t, language } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const today = useMemo(() => new Date().toISOString().split('T')[0], []);

  React.useLayoutEffect(() => {
    navigation.setOptions({
      title: t('myPets'),
      headerRight: () => (
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            navigation.navigate('AddEditPet', {});
          }}
          style={({ pressed }) => [styles.headerBtn, { opacity: pressed ? 0.7 : 1, marginRight: 2 }]}
          accessibilityLabel={t('addPet')}
          accessibilityRole="button"
        >
          <Ionicons name="add-circle" size={30} color={colors.primary[500]} />
        </Pressable>
      ),
      headerLeft: () => (
        <Pressable
          onPress={() => navigation.navigate('Settings')}
          style={({ pressed }) => [styles.headerBtn, { opacity: pressed ? 0.7 : 1, marginRight: 12 }]}
          accessibilityLabel={t('settings')}
          accessibilityRole="button"
        >
          <Ionicons name="settings-outline" size={23} color={colors.subtext} />
        </Pressable>
      ),
    });
  }, [navigation, colors, t]);

  const dashboardSummary = useMemo(() => {
    const now = new Date();
    let totalFoodRatio = 0;
    let upcomingCount = 0;
    let overdueCareCount = 0;

    for (const pet of pets) {
      const food = pet.foodLogs
        .filter((l) => l.date.startsWith(today))
        .reduce((s, l) => s + l.amountGrams, 0);
      totalFoodRatio += Math.min(food / (pet.foodTargetGrams || 300), 1);

      for (const ev of pet.healthEvents) {
        const target = ev.nextDueDate ?? ev.date;
        const d = parseISO(target);
        if (isAfter(d, now) && differenceInDays(d, now) <= 30) {
          upcomingCount += 1;
        }
      }

      for (const task of pet.careTasks ?? []) {
        if (!task.lastDone) {
          overdueCareCount += 1;
        } else if (differenceInDays(addDays(parseISO(task.lastDone), task.frequencyDays), now) <= 0) {
          overdueCareCount += 1;
        }
      }
    }

    const avgNutritionPct = pets.length > 0 ? Math.round((totalFoodRatio / pets.length) * 100) : 0;
    return { avgNutritionPct, upcomingCount, overdueCareCount };
  }, [pets, today]);

  const filtered = useMemo(() => {
    let list = pets;
    if (filter !== 'all') list = list.filter((p) => p.type === filter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (p) => p.name.toLowerCase().includes(q) || p.breed.toLowerCase().includes(q)
      );
    }
    return list;
  }, [pets, filter, search]);

  const renderItem: ListRenderItem<Pet> = useCallback(
    ({ item, index }) => {
      const foodTarget = item.foodTargetGrams || 300;
      const waterTarget = item.waterTargetServings || 4;
      const todaysFood = item.foodLogs
        .filter((l) => l.date.startsWith(today))
        .reduce((s, l) => s + l.amountGrams, 0);
      const todaysWater = item.waterLogs
        .filter((l) => l.date.startsWith(today))
        .reduce((s, l) => s + l.servings, 0);
      const foodProg = Math.min(todaysFood / foodTarget, 1);
      const waterProg = Math.min(todaysWater / waterTarget, 1);

      const now = new Date();
      const overdueTasks = (item.careTasks ?? []).filter((task) => {
        if (!task.lastDone) return true;
        return differenceInDays(addDays(parseISO(task.lastDone), task.frequencyDays), now) <= 0;
      }).length;

      const nextEvent = item.healthEvents
        .filter((e) => e.status !== 'not_needed')
        .map((e) => ({ title: e.title, due: e.nextDueDate ?? e.date }))
        .filter((e) => isAfter(parseISO(e.due), now))
        .sort((a, b) => parseISO(a.due).getTime() - parseISO(b.due).getTime())[0];

      const speciesEmoji = item.type === 'dog' ? '🐕' : item.type === 'cat' ? '🐈' : '🐾';

      return (
        <FadeInView delay={index * 70}>
          <Pressable
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
              navigation.navigate('PetProfile', { petId: item.id });
            }}
            style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
            accessibilityLabel={`${t('edit')} ${item.name}`}
            accessibilityRole="button"
          >
            <Card style={[styles.petCard, { backgroundColor: colors.card }]}>
              {/* Top Row */}
              <View style={styles.petCardTop}>
                <View style={styles.avatarWrap}>
                  <Avatar
                    uri={item.avatarUri}
                    size={62}
                    style={{ borderWidth: 3, borderColor: colors.primary[100] }}
                  />
                  <View style={[styles.speciesBadge, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Typography style={{ fontSize: 12 }}>{speciesEmoji}</Typography>
                  </View>
                </View>

                <View style={styles.petInfo}>
                  <View style={styles.nameRow}>
                    <Typography variant="heading" style={[styles.petName, { color: colors.text }]}>
                      {item.name}
                    </Typography>
                    <Typography style={{ color: item.gender === 'male' ? colors.primary[500] : '#EC4899', fontSize: 14, marginLeft: 6 }}>
                      {item.gender === 'male' ? '♂' : '♀'}
                    </Typography>
                    {item.weightKg > 0 && (
                      <View style={[styles.weightPill, { backgroundColor: colors.primary[100] }]}>
                        <Typography style={{ color: colors.primary[700], fontSize: 11, fontWeight: '700' }}>
                          {item.weightKg} kg
                        </Typography>
                      </View>
                    )}
                  </View>
                  <Typography variant="caption" style={{ color: colors.subtext, fontSize: 13 }}>
                    {item.breed || t(item.type)}
                  </Typography>
                  {item.dateOfBirth ? (
                    <Typography variant="caption" style={{ color: colors.subtext, fontSize: 12, marginTop: 1 }}>
                      {formatAge(item.dateOfBirth, t)}
                    </Typography>
                  ) : null}
                </View>

                <Ionicons name="chevron-forward" size={20} color={colors.neutral[300]} />
              </View>

              {/* Daily Nutrition Mini Bars */}
              <View style={styles.miniStatsBox}>
                <View style={styles.miniBarCol}>
                  <View style={styles.miniBarLabelRow}>
                    <View style={styles.miniLabel}>
                      <Ionicons name="restaurant-outline" size={12} color={colors.primary[700]} />
                      <Typography variant="caption" style={{ color: colors.subtext, fontSize: 11, marginLeft: 4 }}>{t('food')}</Typography>
                    </View>
                    <Typography variant="caption" style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>
                      {todaysFood}/{foodTarget}g
                    </Typography>
                  </View>
                  <ProgressBar progress={foodProg} color={colors.primary[500]} style={styles.miniBar} />
                </View>
                <View style={{ width: 12 }} />
                <View style={styles.miniBarCol}>
                  <View style={styles.miniBarLabelRow}>
                    <View style={styles.miniLabel}>
                      <Ionicons name="water-outline" size={12} color={colors.teal[500]} />
                      <Typography variant="caption" style={{ color: colors.subtext, fontSize: 11, marginLeft: 4 }}>{t('water')}</Typography>
                    </View>
                    <Typography variant="caption" style={{ color: colors.text, fontSize: 11, fontWeight: '600' }}>
                      {todaysWater}/{waterTarget}
                    </Typography>
                  </View>
                  <ProgressBar progress={waterProg} color={colors.teal[500]} style={styles.miniBar} />
                </View>
              </View>

              {/* Status Pills */}
              {(nextEvent || overdueTasks > 0) && (
                <View style={styles.statusPillsRow}>
                  {nextEvent && (
                    <View style={[styles.statusPill, { backgroundColor: `${colors.success}1A` }]}>
                      <Ionicons name="calendar-outline" size={12} color={colors.success} />
                      <Typography style={{ color: colors.success, fontSize: 11, fontWeight: '600', marginLeft: 4 }} numberOfLines={1}>
                        {nextEvent.title} · {formatDueDate(nextEvent.due, language)}
                      </Typography>
                    </View>
                  )}
                  {overdueTasks > 0 && (
                    <View style={[styles.statusPill, { backgroundColor: `${colors.warning}20` }]}>
                      <Ionicons name="notifications-outline" size={12} color={colors.warning} />
                      <Typography style={{ color: colors.warning, fontSize: 11, fontWeight: '700', marginLeft: 4 }}>
                        {overdueTasks} {t('careDue')}
                      </Typography>
                    </View>
                  )}
                </View>
              )}
            </Card>
          </Pressable>
        </FadeInView>
      );
    },
    [navigation, colors, isDark, t, today, language]
  );

  const filters: { key: Filter; label: string }[] = [
    { key: 'all', label: t('filterAll') },
    { key: 'dog', label: t('dog') },
    { key: 'cat', label: t('cat') },
    { key: 'other', label: t('other') },
  ];

  const quickTools = [
    {
      key: 'ToxicGuide',
      icon: 'warning-outline' as const,
      title: t('toxicGuide'),
      color: colors.warning,
      onPress: () => navigation.navigate('ToxicGuide', { petId: pets[0]?.id }),
    },
    {
      key: 'VetMap',
      icon: 'map-outline' as const,
      title: t('vetMap'),
      color: colors.primary[500],
      onPress: () => navigation.navigate('VetMap'),
    },
    {
      key: 'Insurance',
      icon: 'shield-checkmark-outline' as const,
      title: t('insurance'),
      color: colors.success,
      onPress: () => navigation.navigate('Insurance'),
    },
    {
      key: 'FamilySync',
      icon: 'people-outline' as const,
      title: t('familySync'),
      color: '#8B5CF6',
      onPress: () => navigation.navigate('FamilySync'),
    },
  ];

  if (pets.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: colors.background }]}>
        <View style={[styles.emptyIconCircle, { backgroundColor: colors.primary[100] }]}>
          <Ionicons name="paw" size={64} color={colors.primary[500]} />
        </View>
        <Typography variant="heading" style={[styles.emptyTitle, { color: colors.text }]}>
          {t('welcome')}
        </Typography>
        <Typography variant="body" style={[styles.emptySubtitle, { color: colors.subtext }]}>
          {t('welcomeSubtitle')}
        </Typography>
        <Button
          title={t('addFirstPet')}
          onPress={() => navigation.navigate('AddEditPet', {})}
          style={styles.emptyButton}
          accessibilityLabel={t('addFirstPet')}
        />
      </View>
    );
  }

  const gradient = isDark ? heroGradient.dark : heroGradient.light;
  const hour = new Date().getHours();
  const greeting = t(hour < 12 ? 'greetingMorning' : hour < 18 ? 'greetingAfternoon' : 'greetingEvening');

  const ListHeader = (
    <View>
      {/* Hero Summary Card */}
      <LinearGradient
        colors={gradient}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <View style={styles.heroDecor1} />
        <View style={styles.heroDecor2} />
        <View style={styles.heroTopRow}>
          <View>
            <Typography style={styles.heroDate}>
              {formatLocalizedDate(new Date(), 'EEEE, dd MMMM', language)}
            </Typography>
            <Typography style={styles.heroTitle}>{greeting}</Typography>
          </View>
          <View style={styles.heroPawCircle}>
            <Ionicons name="paw" size={24} color="#FFFFFF" />
          </View>
        </View>

        <View style={styles.heroStatsRow}>
          <View style={styles.heroStatPill}>
            <Typography style={styles.heroStatValue}>{pets.length}</Typography>
            <Typography style={styles.heroStatLabel}>{t('myPets')}</Typography>
          </View>
          <View style={styles.heroStatPill}>
            <Typography style={styles.heroStatValue}>{dashboardSummary.avgNutritionPct}%</Typography>
            <Typography style={styles.heroStatLabel}>{t('todaysNutrition')}</Typography>
          </View>
          <View style={styles.heroStatPill}>
            <Typography style={styles.heroStatValue}>
              {dashboardSummary.upcomingCount + dashboardSummary.overdueCareCount}
            </Typography>
            <Typography style={styles.heroStatLabel}>{t('careSchedule')}</Typography>
          </View>
        </View>
      </LinearGradient>

      {/* Today: quick logging across pets */}
      <TodayCard
        pets={pets}
        onOpenPet={(petId) => navigation.navigate('PetProfile', { petId })}
        onOpenVaccine={(petId) => navigation.navigate('VaccinePlan', { petId })}
        supplies={supplies}
        onOpenSupplies={() => navigation.navigate('Supplies')}
        beforeFoodLog={feedingGuard}
      />

      {/* Shortcuts that cover every pet */}
      <View style={styles.linkRow}>
        {[
          { key: 'FamilyLog' as const, icon: 'people-outline', label: t('familyLog'), color: colors.teal[500] },
          { key: 'Supplies' as const, icon: 'cube-outline', label: t('stockTitle'), color: colors.violet[500] },
        ].map((l) => (
          <Pressable key={l.key} onPress={() => navigation.navigate(l.key)} accessibilityRole="button" accessibilityLabel={l.label}
            style={[styles.linkBtn, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Ionicons name={l.icon as any} size={18} color={l.color} />
            <Typography style={{ color: colors.text, fontWeight: '600', marginLeft: 8, fontSize: 14 }}>{l.label}</Typography>
          </Pressable>
        ))}
      </View>

      {/* Search */}
      <View style={[styles.searchRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Ionicons name="search-outline" size={18} color={colors.subtext} style={{ marginRight: 8 }} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder={t('searchPets')}
          placeholderTextColor={colors.subtext}
          value={search}
          onChangeText={setSearch}
          accessibilityLabel={t('searchPets')}
        />
        {search.length > 0 && (
          <Pressable onPress={() => setSearch('')} accessibilityRole="button" accessibilityLabel={t('close')}>
            <Ionicons name="close-circle" size={18} color={colors.subtext} />
          </Pressable>
        )}
      </View>

      {/* Filter chips */}
      <View style={styles.filterRow}>
        {filters.map(({ key, label }) => (
          <Pressable
            key={key}
            onPress={() => setFilter(key)}
            style={[
              styles.chip,
              {
                borderColor: filter === key ? colors.text : colors.border,
                backgroundColor: filter === key ? colors.text : colors.card,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={label}
          >
            <Typography
              style={{
                fontSize: 13,
                color: filter === key ? colors.background : colors.subtext,
                fontWeight: '600',
              }}
            >
              {label}
            </Typography>
          </Pressable>
        ))}
      </View>

      {/* Compare button */}
      {pets.length >= 2 && (
        <Pressable
          onPress={() => navigation.navigate('Compare')}
          style={[styles.compareBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel={t('compareTitle')}
        >
          <Typography style={{ color: colors.primary[500], fontWeight: '600', fontSize: 14 }}>
            ⚖️ {t('compareTitle')}
          </Typography>
        </Pressable>
      )}
    </View>
  );

  const ListFooter = (
    <View style={styles.footerSection}>
      {/* Add Pet CTA */}
      <Pressable
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          navigation.navigate('AddEditPet', {});
        }}
        style={[styles.addPetDashed, { borderColor: colors.primary[500], backgroundColor: colors.primary[100] }]}
        accessibilityRole="button"
        accessibilityLabel={t('addPet')}
      >
        <Ionicons name="add-circle-outline" size={22} color={colors.primary[700]} />
        <Typography style={{ color: colors.primary[700], fontWeight: '700', marginLeft: 8, fontSize: 14 }}>
          {t('addPet')}
        </Typography>
      </Pressable>

      {/* Quick Tools Bento Grid */}
      <View style={styles.bentoGrid}>
        {quickTools.map((tool) => (
          <Pressable
            key={tool.key}
            onPress={tool.onPress}
            style={({ pressed }) => [
              styles.bentoCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={tool.title}
          >
            <View style={[styles.bentoIconWrap, { backgroundColor: `${tool.color}20` }]}>
              <Ionicons name={tool.icon} size={22} color={tool.color} />
            </View>
            <Typography
              style={{ color: colors.text, fontWeight: '600', fontSize: 13, marginTop: 10 }}
              numberOfLines={2}
            >
              {tool.title}
            </Typography>
          </Pressable>
        ))}
      </View>
    </View>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        ListHeaderComponent={ListHeader}
        ListFooterComponent={ListFooter}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.noResults}>
            <Typography variant="caption" style={{ color: colors.subtext, textAlign: 'center' }}>
              {t('noPetsMatchSearch')}
            </Typography>
          </View>
        }
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerBtn: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  listContent: { padding: styling.spacing[16], paddingBottom: 40 },

  // Hero card
  heroCard: {
    borderRadius: styling.radius.lg,
    padding: 18,
    marginBottom: 14,
    overflow: 'hidden',
  },
  heroDecor1: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: 'rgba(255,255,255,0.08)',
    top: -40,
    right: -30,
  },
  heroDecor2: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(255,255,255,0.06)',
    bottom: -30,
    left: -20,
  },
  heroTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  heroDate: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 12,
    fontWeight: '500',
    textTransform: 'capitalize',
  },
  heroTitle: { color: '#FFFFFF', fontSize: 26, fontWeight: '800', marginTop: 2, letterSpacing: -0.5 },
  heroPawCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroStatsRow: { flexDirection: 'row', gap: 8 },
  heroStatPill: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: styling.radius.md,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  heroStatValue: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  heroStatLabel: { color: 'rgba(255,255,255,0.82)', fontSize: 10, marginTop: 2, textAlign: 'center' },

  // Search & Filters
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: styling.radius.md,
    borderWidth: 1,
    paddingHorizontal: styling.spacing[16],
    paddingVertical: 12,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 15, padding: 0 },
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  chip: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: styling.radius.full, borderWidth: 1 },
  compareBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: styling.borderRadius,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: 14,
  },

  // Pet Card
  petCard: { borderRadius: styling.radius.lg, padding: 16, marginBottom: 14 },
  petCardTop: { flexDirection: 'row', alignItems: 'center' },
  avatarWrap: { position: 'relative', marginRight: 14 },
  speciesBadge: {
    position: 'absolute',
    bottom: -2,
    right: -4,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petInfo: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', marginBottom: 3 },
  petName: { fontSize: 18, fontWeight: '700' },
  weightPill: { marginLeft: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10 },
  miniStatsBox: {
    flexDirection: 'row',
    marginTop: 14,
  },
  miniBarCol: { flex: 1 },
  miniLabel: { flexDirection: 'row', alignItems: 'center' },
  linkRow: { flexDirection: 'row', gap: 10, marginHorizontal: 16, marginBottom: 16 },
  linkBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 12, borderRadius: 16, borderWidth: 1 },
  miniBarLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  miniBar: { height: 6 },
  statusPillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    maxWidth: '100%',
  },

  // Footer & Bento Grid
  footerSection: { marginTop: 4 },
  addPetDashed: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    marginBottom: 16,
  },
  bentoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  bentoCard: {
    width: '48.3%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
  },
  bentoIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Empty state
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: styling.spacing[32],
  },
  emptyIconCircle: {
    width: 120,
    height: 120,
    borderRadius: 60,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: styling.spacing[24],
  },
  emptyTitle: { fontSize: 24, marginBottom: styling.spacing[8], textAlign: 'center' },
  emptySubtitle: { textAlign: 'center', marginBottom: styling.spacing[32] },
  emptyButton: { width: '100%' },
  noResults: { alignItems: 'center', marginVertical: 28 },
});
