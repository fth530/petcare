import React, { useState, useMemo } from 'react';
import { View, StyleSheet, ScrollView, Pressable, TextInput, Linking, Platform } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import type { TranslationKey } from '../i18n/translations';
import { translate } from '../i18n/translate';

type Props = NativeStackScreenProps<RootStackParamList, 'ToxicGuide'>;

type SafetyLevel = 'toxic' | 'caution' | 'safe';
type SpeciesFilter = 'all' | 'dog' | 'cat';
type SafetyFilter = 'all' | SafetyLevel;

/** Names and texts live in the translations as tox_<key>_n (name), _s (what it does) and _a (what to do). */
interface GuideItem {
  id: string;
  key: string;
  category: 'food' | 'plant';
  safety: SafetyLevel;
  species: 'both' | 'dog' | 'cat';
}

const toxKey = (item: GuideItem, part: 'n' | 's' | 'a') => `tox_${item.key}_${part}` as TranslationKey;

const TOXIC_GUIDE_DATA: GuideItem[] = [
  { id: 'chocolate', key: 'chocolate', category: 'food', safety: 'toxic', species: 'both' },
  { id: 'grapes', key: 'grapes', category: 'food', safety: 'toxic', species: 'both' },
  { id: 'onion-garlic', key: 'onion_garlic', category: 'food', safety: 'toxic', species: 'both' },
  { id: 'xylitol', key: 'xylitol', category: 'food', safety: 'toxic', species: 'dog' },
  { id: 'lilies', key: 'lilies', category: 'plant', safety: 'toxic', species: 'cat' },
  { id: 'sago-palm', key: 'sago_palm', category: 'plant', safety: 'toxic', species: 'both' },
  { id: 'macadamia', key: 'macadamia', category: 'food', safety: 'toxic', species: 'dog' },
  { id: 'caffeine', key: 'caffeine', category: 'food', safety: 'toxic', species: 'both' },
  { id: 'alcohol', key: 'alcohol', category: 'food', safety: 'toxic', species: 'both' },
  { id: 'aloe-vera', key: 'aloe_vera', category: 'plant', safety: 'toxic', species: 'both' },
  { id: 'tulip', key: 'tulip', category: 'plant', safety: 'toxic', species: 'both' },
  { id: 'avocado', key: 'avocado', category: 'food', safety: 'caution', species: 'both' },
  { id: 'cooked-bones', key: 'cooked_bones', category: 'food', safety: 'caution', species: 'both' },
  { id: 'dairy', key: 'dairy', category: 'food', safety: 'caution', species: 'both' },
  { id: 'carrots', key: 'carrots', category: 'food', safety: 'safe', species: 'both' },
  { id: 'blueberries', key: 'blueberries', category: 'food', safety: 'safe', species: 'both' },
  { id: 'pumpkin', key: 'pumpkin', category: 'food', safety: 'safe', species: 'both' },
  { id: 'chicken', key: 'chicken', category: 'food', safety: 'safe', species: 'both' },
  { id: 'watermelon', key: 'watermelon', category: 'food', safety: 'safe', species: 'both' },
];

export const ToxicGuideScreen: React.FC<Props> = ({ route }) => {
  const petId = route.params?.petId;
  const pet = usePetStore((s) => (petId ? s.pets.find((p) => p.id === petId) : undefined));
  const { colors } = useTheme();
  const { t, upper, language } = useTranslation();

  const [query, setQuery] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter>(
    pet?.type === 'dog' || pet?.type === 'cat' ? pet.type : 'all'
  );
  const [safetyFilter, setSafetyFilter] = useState<SafetyFilter>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase(language);
    return TOXIC_GUIDE_DATA.filter((item) => {
      if (speciesFilter !== 'all' && item.species !== 'both' && item.species !== speciesFilter) {
        return false;
      }
      if (safetyFilter !== 'all' && item.safety !== safetyFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t(toxKey(item, 'n')).toLocaleLowerCase(language).includes(q) ||
        translate('en', toxKey(item, 'n')).toLowerCase().includes(q) ||
        t(toxKey(item, 's')).toLocaleLowerCase(language).includes(q)
      );
    });
  }, [query, speciesFilter, safetyFilter, t, language]);

  const openEmergencyVet = () => {
    if (pet?.vet?.phone) {
      Linking.openURL(`tel:${pet.vet.phone}`).catch(() => {});
      return;
    }
    const q = encodeURIComponent('24 hour emergency veterinary clinic near me');
    const url = Platform.OS === 'ios' ? `maps:0,0?q=${q}` : `https://www.google.com/maps/search/?api=1&query=${q}`;
    Linking.openURL(url).catch(() => {});
  };

  const safetyMeta: Record<SafetyLevel, { label: string; color: string; icon: React.ComponentProps<typeof Ionicons>['name'] }> = {
    toxic: { label: upper(t('safetyToxic')), color: colors.error, icon: 'warning-outline' },
    caution: { label: upper(t('safetyCaution')), color: colors.warning, icon: 'alert-circle-outline' },
    safe: { label: upper(t('safetySafe')), color: colors.success, icon: 'checkmark-circle-outline' },
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Emergency Banner */}
        <Pressable
          onPress={openEmergencyVet}
          style={[styles.emergencyBar, { backgroundColor: `${colors.error}18`, borderColor: colors.error }]}
          accessibilityRole="button"
          accessibilityLabel={t('emergencyVet')}
        >
          <Ionicons name="call-outline" size={20} color={colors.error} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Typography style={{ color: colors.error, fontWeight: '700', fontSize: 14 }}>
              {pet?.vet?.phone ? `${t('callVet')}: ${pet.vet.name || pet.vet.clinic}` : t('emergencyVet')}
            </Typography>
            <Typography variant="caption" style={{ color: colors.subtext }}>
              {t('poisonBanner')}
            </Typography>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.error} />
        </Pressable>

        {/* Search */}
        <View style={[styles.searchRow, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.subtext} style={{ marginRight: 8 }} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder={t('searchToxicPlaceholder')}
            placeholderTextColor={colors.subtext}
            value={query}
            onChangeText={setQuery}
            accessibilityLabel={t('searchToxicPlaceholder')}
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel={t('close')}>
              <Ionicons name="close-circle" size={18} color={colors.subtext} />
            </Pressable>
          )}
        </View>

        {/* Species Filter */}
        <View style={styles.filterRow}>
          {(['all', 'dog', 'cat'] as SpeciesFilter[]).map((sp) => (
            <Pressable
              key={sp}
              onPress={() => setSpeciesFilter(sp)}
              style={[
                styles.chip,
                {
                  borderColor: speciesFilter === sp ? colors.primary[500] : colors.border,
                  backgroundColor: speciesFilter === sp ? colors.primary[100] : colors.card,
                },
              ]}
              accessibilityRole="button"
            >
              <Typography
                style={{
                  fontSize: 12,
                  color: speciesFilter === sp ? colors.primary[700] : colors.subtext,
                  fontWeight: speciesFilter === sp ? '600' : '400',
                }}
              >
                {sp === 'all' ? t('filterAll') : t(sp)}
              </Typography>
            </Pressable>
          ))}
        </View>

        {/* Safety Filter */}
        <View style={styles.filterRow}>
          {(['all', 'toxic', 'caution', 'safe'] as SafetyFilter[]).map((sf) => {
            const activeColor =
              sf === 'toxic'
                ? colors.error
                : sf === 'caution'
                ? colors.warning
                : sf === 'safe'
                ? colors.success
                : colors.primary[500];
            const active = safetyFilter === sf;
            return (
              <Pressable
                key={sf}
                onPress={() => setSafetyFilter(sf)}
                style={[
                  styles.chip,
                  {
                    borderColor: active ? activeColor : colors.border,
                    backgroundColor: active ? `${activeColor}22` : colors.card,
                  },
                ]}
                accessibilityRole="button"
              >
                <Typography
                  style={{
                    fontSize: 12,
                    color: active ? activeColor : colors.subtext,
                    fontWeight: active ? '700' : '400',
                    textTransform: 'capitalize',
                  }}
                >
                  {sf === 'all'
                    ? t('filterAll')
                    : sf === 'toxic'
                    ? t('safetyToxic')
                    : sf === 'caution'
                    ? t('safetyCaution')
                    : t('safetySafe')}
                </Typography>
              </Pressable>
            );
          })}
        </View>

        {/* Results */}
        {filtered.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Ionicons name="search-outline" size={36} color={colors.neutral[300]} />
            <Typography variant="caption" style={{ color: colors.subtext, marginTop: 8 }}>
              {t('noMatchingItems')}
            </Typography>
          </Card>
        ) : (
          filtered.map((item) => {
            const meta = safetyMeta[item.safety];
            return (
              <Card
                key={item.id}
                style={[styles.itemCard, { borderLeftWidth: 4, borderLeftColor: meta.color }]}
              >
                <View style={styles.itemHeader}>
                  <View style={{ flex: 1 }}>
                    <Typography style={{ fontWeight: '700', fontSize: 15, color: colors.text }}>
                      {t(toxKey(item, 'n'))}
                    </Typography>
                    <Typography variant="caption" style={{ color: colors.subtext }}>
                      {item.category === 'plant' ? `🌿 ${t('toxPlant')}` : `🍽️ ${t('toxFood')}`} ·{' '}
                      {item.species === 'both' ? '🐕 🐈' : item.species === 'dog' ? '🐕' : '🐈'}
                    </Typography>
                  </View>
                  <View style={[styles.safetyBadge, { backgroundColor: `${meta.color}22` }]}>
                    <Ionicons name={meta.icon} size={13} color={meta.color} />
                    <Typography style={{ fontSize: 11, fontWeight: '700', color: meta.color, marginLeft: 4 }}>
                      {meta.label}
                    </Typography>
                  </View>
                </View>
                <Typography style={{ color: colors.text, fontSize: 13, marginTop: 8, lineHeight: 19 }}>
                  {t(toxKey(item, 's'))}
                </Typography>
                <Typography variant="caption" style={{ color: colors.subtext, marginTop: 6, fontStyle: 'italic' }}>
                  {t(toxKey(item, 'a'))}
                </Typography>
              </Card>
            );
          })
        )}

        <View style={{ height: 24 }} />
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16 },
  emergencyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: styling.borderRadius,
    borderWidth: 1,
    marginBottom: 14,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: styling.borderRadius,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  searchInput: { flex: 1, fontSize: 14, padding: 0 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20, borderWidth: 1 },
  emptyCard: { alignItems: 'center', paddingVertical: 32 },
  itemCard: { marginBottom: 12, padding: 14 },
  itemHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  safetyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
});
