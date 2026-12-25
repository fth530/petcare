import React, { useCallback, useContext, useMemo, useState } from 'react';
import {
  View,
  StyleSheet,
  FlatList,
  Pressable,
  ListRenderItem,
  ScrollView,
  TextInput,
  useWindowDimensions,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { Typography } from '../components/Typography';
import { Button } from '../components/Button';
import { PeekingPet } from '../components/PetArt';
import { PetPanel } from '../components/PetPanel';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTones } from '../hooks/usePetTone';
import { useTranslation } from '../i18n';
import { Pet } from '../types/PetCare';
import { formatLocalizedDate } from '../utils/dateUtils';
import { TodayCard } from '../components/TodayCard';
import { useFeedingGuard } from '../hooks/useFeedingGuard';
import { useIsPro } from '../hooks/useProSync';
import { canAddPet } from '../store/proStore';

type Props = NativeStackScreenProps<RootStackParamList, 'PetList'>;
type Filter = 'all' | 'dog' | 'cat' | 'other';

export const PetListScreen: React.FC<Props> = ({ navigation }) => {
  const pets = usePetStore((state) => state.pets);
  const isPro = useIsPro();
  // The free plan has room for one pet; past that, adding one opens Pro. Existing pets stay usable.
  const goAddPet = () => (canAddPet(pets.length, isPro) ? navigation.navigate('AddEditPet', {}) : navigation.navigate('Pro', { reason: 'pets' }));
  const supplies = usePetStore((state) => state.supplies);
  const feedingGuard = useFeedingGuard();
  const { colors } = useTheme();
  const tones = useTones();
  const { width } = useWindowDimensions();
  const topInset = useContext(SafeAreaInsetsContext)?.top ?? 0;
  const { t, language } = useTranslation();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const today = useMemo(() => new Date().toISOString().split('T')[0], []);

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

  const openPet = useCallback((petId: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    navigation.navigate('PetProfile', { petId });
  }, [navigation]);

  // With more than one pet the next panel shows at the edge, so it is clear there is more to swipe to.
  const panelWidth = Math.min(width - GUTTER * 2 - (filtered.length > 1 ? 32 : 0), 460);

  const renderItem: ListRenderItem<Pet> = useCallback(
    ({ item }) => <PetPanel pet={item} width={panelWidth} today={today} onPress={openPet} />,
    [panelWidth, today, openPet]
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
      color: colors.teal[500],
      onPress: () => navigation.navigate('Insurance'),
    },
    {
      key: 'FamilySync',
      icon: 'people-outline' as const,
      title: t('familySync'),
      color: colors.violet[500],
      onPress: () => navigation.navigate('FamilySync'),
    },
  ];

  if (pets.length === 0) {
    return (
      <View style={[styles.emptyContainer, { backgroundColor: tones[0].bg, paddingTop: topInset }]}>
        <View style={styles.emptyArt}>
          <PeekingPet pet={EMPTY_CAT} size={176} style={{ marginRight: -14 }} />
          <PeekingPet pet={EMPTY_DOG} size={208} style={{ marginLeft: -14 }} />
        </View>
        <View style={[styles.emptyShelf, { backgroundColor: colors.background }]}>
          <Typography variant="heading" style={styles.emptyTitle}>{t('welcome')}</Typography>
          <Typography style={[styles.emptySubtitle, { color: colors.subtext }]}>{t('welcomeSubtitle')}</Typography>
          <Button
            title={t('addFirstPet')}
            onPress={() => navigation.navigate('AddEditPet', {})}
            style={styles.emptyButton}
            accessibilityLabel={t('addFirstPet')}
          />
        </View>
      </View>
    );
  }

  const hour = new Date().getHours();
  const greeting = t(hour < 12 ? 'greetingMorning' : hour < 18 ? 'greetingAfternoon' : 'greetingEvening');

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingTop: topInset + 20, paddingBottom: 28 }}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.greetingRow}>
        <View style={{ flex: 1 }}>
          <Typography style={{ color: colors.subtext, fontSize: 15 }}>
            {formatLocalizedDate(new Date(), 'EEEE, dd MMMM', language)}
          </Typography>
          <Typography variant="heading" style={styles.greeting} accessibilityRole="header">{greeting}</Typography>
        </View>
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
            goAddPet();
          }}
          style={({ pressed }) => [styles.addBtn, { backgroundColor: colors.card, opacity: pressed ? 0.6 : 1 }]}
          accessibilityLabel={t('addPet')}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={26} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.gutter}>
      {/* Search and filters only help once there are several pets to look through. */}
      {pets.length >= SEARCH_FROM_PETS && (<>
      <View style={[styles.searchRow, { backgroundColor: colors.card }]}>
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
                backgroundColor: filter === key ? colors.action : colors.card,
              },
            ]}
            accessibilityRole="button"
            accessibilityLabel={label}
          >
            <Typography
              style={{
                fontSize: 13,
                color: filter === key ? colors.onAction : colors.subtext,
                fontWeight: '600',
              }}
            >
              {label}
            </Typography>
          </Pressable>
        ))}
      </View>

      </>)}

      </View>

      <FlatList
        horizontal
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        style={styles.panels}
        contentContainerStyle={styles.panelsContent}
        showsHorizontalScrollIndicator={false}
        snapToInterval={panelWidth + PANEL_GAP}
        decelerationRate="fast"
        ListEmptyComponent={
          <View style={[styles.noResults, { width: width - GUTTER * 2 }]}>
            <Typography variant="caption" style={{ textAlign: 'center' }}>{t('noPetsMatchSearch')}</Typography>
          </View>
        }
      />

      <View style={styles.gutter}>
      {/* Today: quick logging across pets */}
      <TodayCard
        pets={pets}
        onOpenPet={(petId) => navigation.navigate('PetProfile', { petId })}
        onOpenVaccine={(petId) => navigation.navigate('VaccinePlan', { petId })}
        supplies={supplies}
        onOpenSupplies={() => navigation.navigate('Supplies')}
        beforeFoodLog={feedingGuard}
        maxOpen={4}
      />

        <View style={styles.toolGrid}>
          {quickTools.map((tool) => (
            <Pressable
              key={tool.key}
              onPress={tool.onPress}
              style={({ pressed }) => [styles.tool, { backgroundColor: colors.card, opacity: pressed ? 0.7 : 1 }]}
              accessibilityRole="button"
              accessibilityLabel={tool.title}
            >
              <Ionicons name={tool.icon} size={28} color={tool.color} />
              <Typography style={[styles.toolLabel, { color: colors.text }]} numberOfLines={2}>{tool.title}</Typography>
            </Pressable>
          ))}
        </View>

        {pets.length >= 2 && (
          <Button
            title={t('compareTitle')}
            variant="secondary"
            icon={<Ionicons name="git-compare-outline" size={20} color={colors.text} />}
            onPress={() => navigation.navigate('Compare')}
            style={{ marginTop: 14 }}
            accessibilityLabel={t('compareTitle')}
          />
        )}
      </View>
    </ScrollView>
  );
};

const SEARCH_FROM_PETS = 4;
const GUTTER = 20;
const PANEL_GAP = 12;
const EMPTY_DOG = { type: 'dog' as const, breed: 'golden' };
const EMPTY_CAT = { type: 'cat' as const, breed: 'tabby' };

const styles = StyleSheet.create({
  container: { flex: 1 },
  gutter: { paddingHorizontal: GUTTER },
  greetingRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: GUTTER + 4, marginBottom: 22 },
  greeting: { fontSize: 36, fontWeight: '700', letterSpacing: -0.8, marginTop: 2 },
  addBtn: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  panels: { marginBottom: 24 },
  panelsContent: { paddingHorizontal: GUTTER, gap: PANEL_GAP },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: styling.radius.full,
    paddingHorizontal: 18,
    minHeight: 50,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 16, padding: 0 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 18 },
  chip: { paddingHorizontal: 18, minHeight: 44, justifyContent: 'center', borderRadius: styling.radius.full },

  toolGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tool: { flexGrow: 1, flexBasis: '45%', minHeight: 116, borderRadius: styling.radius.lg, padding: 18, justifyContent: 'space-between' },
  toolLabel: { fontWeight: '500', fontSize: 15, lineHeight: 20, marginTop: 14 },

  emptyContainer: { flex: 1 },
  emptyArt: { flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', zIndex: 1 },
  emptyShelf: {
    borderTopLeftRadius: styling.radius.xl,
    borderTopRightRadius: styling.radius.xl,
    paddingHorizontal: 28,
    paddingTop: 72,
    paddingBottom: 48,
  },
  emptyTitle: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.6, marginBottom: 10 },
  emptySubtitle: { fontSize: 17, lineHeight: 25, marginBottom: 32 },
  emptyButton: { width: '100%' },
  noResults: { alignItems: 'center', marginVertical: 28 },
});
