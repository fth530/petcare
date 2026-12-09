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

type Props = NativeStackScreenProps<RootStackParamList, 'ToxicGuide'>;

type SafetyLevel = 'toxic' | 'caution' | 'safe';
type SpeciesFilter = 'all' | 'dog' | 'cat';
type SafetyFilter = 'all' | SafetyLevel;

interface GuideItem {
  id: string;
  name: string;
  trName: string;
  category: 'food' | 'plant';
  safety: SafetyLevel;
  species: 'both' | 'dog' | 'cat';
  summary: string;
  action: string;
}

const TOXIC_GUIDE_DATA: GuideItem[] = [
  {
    id: 'chocolate',
    name: 'Chocolate / Cocoa',
    trName: 'Çikolata / Kakao',
    category: 'food',
    safety: 'toxic',
    species: 'both',
    summary: 'Contains theobromine & caffeine; dark/baking chocolate is most dangerous.',
    action: 'Contact a vet immediately if ingested, especially dark chocolate.',
  },
  {
    id: 'grapes',
    name: 'Grapes & Raisins',
    trName: 'Üzüm & Kuru Üzüm',
    category: 'food',
    safety: 'toxic',
    species: 'both',
    summary: 'Can cause sudden kidney failure even in very small amounts.',
    action: 'Seek urgent veterinary care immediately.',
  },
  {
    id: 'onion-garlic',
    name: 'Onions, Garlic & Chives',
    trName: 'Soğan, Sarımsak & Pırasa',
    category: 'food',
    safety: 'toxic',
    species: 'both',
    summary: 'Damages red blood cells and causes hemolytic anemia (cats are extra sensitive).',
    action: 'Call your vet if eaten raw, cooked, or in powdered form.',
  },
  {
    id: 'xylitol',
    name: 'Xylitol (Birch Sugar / Gum)',
    trName: 'Ksilitol (Tatlandırıcı / Sakız)',
    category: 'food',
    safety: 'toxic',
    species: 'dog',
    summary: 'Triggers rapid insulin release causing severe hypoglycemia and liver failure.',
    action: 'Emergency! Go to a 24/7 vet clinic immediately.',
  },
  {
    id: 'lilies',
    name: 'Lilies (All True Lilies)',
    trName: 'Zambak',
    category: 'plant',
    safety: 'toxic',
    species: 'cat',
    summary: 'Extremely fatal to cats — even pollen or vase water causes acute kidney failure.',
    action: 'Emergency for cats! Immediate vet care required.',
  },
  {
    id: 'sago-palm',
    name: 'Sago Palm',
    trName: 'Sago Palmiyesi',
    category: 'plant',
    safety: 'toxic',
    species: 'both',
    summary: 'All parts (especially seeds) cause severe liver failure.',
    action: 'Emergency! Seek immediate veterinary attention.',
  },
  {
    id: 'macadamia',
    name: 'Macadamia Nuts',
    trName: 'Makadamya Fındığı',
    category: 'food',
    safety: 'toxic',
    species: 'dog',
    summary: 'Causes hind-leg weakness, vomiting, tremors, and hyperthermia in dogs.',
    action: 'Contact your veterinarian promptly.',
  },
  {
    id: 'caffeine',
    name: 'Coffee, Tea & Energy Drinks',
    trName: 'Kahve, Çay & Enerji İçeceği',
    category: 'food',
    safety: 'toxic',
    species: 'both',
    summary: 'Causes restlessness, rapid heart rate, tremors, and seizures.',
    action: 'Call your vet if significant amounts are consumed.',
  },
  {
    id: 'alcohol',
    name: 'Alcohol & Raw Yeast Dough',
    trName: 'Alkol & Çiğ Mayalı Hamur',
    category: 'food',
    safety: 'toxic',
    species: 'both',
    summary: 'Causes ethanol toxicity, low blood sugar, and dangerous stomach expansion.',
    action: 'Urgent veterinary evaluation recommended.',
  },
  {
    id: 'aloe-vera',
    name: 'Aloe Vera',
    trName: 'Aloe Vera',
    category: 'plant',
    safety: 'toxic',
    species: 'both',
    summary: 'Saponins in the leaf sap cause vomiting, diarrhea, and lethargy.',
    action: 'Keep out of reach; consult vet if vomiting persists.',
  },
  {
    id: 'tulip',
    name: 'Tulips & Daffodils',
    trName: 'Lale & Nergis',
    category: 'plant',
    safety: 'toxic',
    species: 'both',
    summary: 'Bulbs are highly concentrated with toxins causing GI upset and cardiac issues.',
    action: 'Contact vet especially if bulbs were chewed.',
  },
  {
    id: 'avocado',
    name: 'Avocado',
    trName: 'Avokado',
    category: 'food',
    safety: 'caution',
    species: 'both',
    summary: 'Pit is a choking hazard; high fat can trigger pancreatitis; skin contains persin.',
    action: 'Avoid feeding; monitor for vomiting or diarrhea.',
  },
  {
    id: 'cooked-bones',
    name: 'Cooked Bones',
    trName: 'Pişmiş Kemik',
    category: 'food',
    safety: 'caution',
    species: 'both',
    summary: 'Splinters easily and can cause choking or internal GI perforation.',
    action: 'Never give cooked poultry/meat bones; watch for gagging or abdominal pain.',
  },
  {
    id: 'dairy',
    name: 'Milk & Cheese (Dairy)',
    trName: 'Süt & Peynir',
    category: 'food',
    safety: 'caution',
    species: 'both',
    summary: 'Most adult cats and many dogs are lactose intolerant, causing diarrhea.',
    action: 'Offer only tiny amounts of plain yogurt/cheese if tolerated, or avoid.',
  },
  {
    id: 'carrots',
    name: 'Carrots',
    trName: 'Havuç',
    category: 'food',
    safety: 'safe',
    species: 'both',
    summary: 'Low-calorie, rich in fiber and beta-carotene; great crunchy treat.',
    action: 'Serve raw or steamed in bite-sized pieces.',
  },
  {
    id: 'blueberries',
    name: 'Blueberries',
    trName: 'Yaban Mersini',
    category: 'food',
    safety: 'safe',
    species: 'both',
    summary: 'Antioxidant-rich, low-calorie fruit safe for both dogs and cats.',
    action: 'Wash well and serve fresh or frozen in moderation.',
  },
  {
    id: 'pumpkin',
    name: 'Plain Cooked Pumpkin',
    trName: 'Sade Pişmiş Balkabağı',
    category: 'food',
    safety: 'safe',
    species: 'both',
    summary: 'Excellent soluble fiber that helps soothe mild constipation or diarrhea.',
    action: 'Use plain pumpkin only (no sugar, nutmeg, or pie spices).',
  },
  {
    id: 'chicken',
    name: 'Plain Cooked Chicken',
    trName: 'Sade Haşlanmış Tavuk',
    category: 'food',
    safety: 'safe',
    species: 'both',
    summary: 'Lean, easily digestible protein (unless pet has a poultry allergy).',
    action: 'Serve boneless, skinless, unseasoned.',
  },
  {
    id: 'watermelon',
    name: 'Seedless Watermelon',
    trName: 'Çekirdeksiz Karpuz',
    category: 'food',
    safety: 'safe',
    species: 'both',
    summary: 'Hydrating summer treat packed with vitamins A & C.',
    action: 'Remove all seeds and rind before serving.',
  },
];

export const ToxicGuideScreen: React.FC<Props> = ({ route }) => {
  const petId = route.params?.petId;
  const pet = usePetStore((s) => (petId ? s.pets.find((p) => p.id === petId) : undefined));
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [query, setQuery] = useState('');
  const [speciesFilter, setSpeciesFilter] = useState<SpeciesFilter>(
    pet?.type === 'dog' || pet?.type === 'cat' ? pet.type : 'all'
  );
  const [safetyFilter, setSafetyFilter] = useState<SafetyFilter>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOXIC_GUIDE_DATA.filter((item) => {
      if (speciesFilter !== 'all' && item.species !== 'both' && item.species !== speciesFilter) {
        return false;
      }
      if (safetyFilter !== 'all' && item.safety !== safetyFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.trName.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [query, speciesFilter, safetyFilter]);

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
    toxic: { label: t('safetyToxic').toUpperCase(), color: colors.error, icon: 'warning-outline' },
    caution: { label: t('safetyCaution').toUpperCase(), color: colors.warning, icon: 'alert-circle-outline' },
    safe: { label: t('safetySafe').toUpperCase(), color: colors.success, icon: 'checkmark-circle-outline' },
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Emergency Banner */}
        <Pressable
          onPress={openEmergencyVet}
          style={[styles.emergencyBar, { backgroundColor: `${colors.error}18`, borderColor: colors.error }]}
          accessibilityRole="button"
          accessibilityLabel="Emergency vet contact"
        >
          <Ionicons name="call-outline" size={20} color={colors.error} />
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Typography style={{ color: colors.error, fontWeight: '700', fontSize: 14 }}>
              {pet?.vet?.phone ? `${t('callVet')}: ${pet.vet.name || pet.vet.clinic}` : t('emergencyVet')}
            </Typography>
            <Typography variant="caption" style={{ color: colors.subtext }}>
              Suspected poisoning? Tap for immediate help.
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
            accessibilityLabel="Search toxic foods and plants"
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
                      {item.name}
                    </Typography>
                    <Typography variant="caption" style={{ color: colors.subtext }}>
                      {item.trName} · {item.category === 'plant' ? '🌿 Plant' : '🍽️ Food'} ·{' '}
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
                  {item.summary}
                </Typography>
                <Typography variant="caption" style={{ color: colors.subtext, marginTop: 6, fontStyle: 'italic' }}>
                  {item.action}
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
