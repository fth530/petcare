import React, { useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { useHouseholdStore } from '../store/householdStore';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { formatLocalizedDate } from '../utils/dateUtils';
import { buildFamilyLog, FamilyLogEntry } from '../utils/familyLog';
import { isCloudSyncConfigured } from '../services/CloudSyncService';

type Props = NativeStackScreenProps<RootStackParamList, 'FamilyLog'>;

const KIND_ICON: Record<FamilyLogEntry['kind'], string> = {
  food: 'restaurant-outline', water: 'water-outline', medication: 'medkit-outline',
  care: 'checkmark-circle-outline', vaccine: 'shield-checkmark-outline',
};

export const FamilyLogScreen: React.FC<Props> = ({ navigation }) => {
  const pets = usePetStore((s) => s.pets);
  const householdCode = useHouseholdStore((s) => s.householdCode);
  const memberName = useHouseholdStore((s) => s.memberName);
  const lastSyncedAt = useHouseholdStore((s) => s.lastSyncedAt);
  const { colors } = useTheme();
  const { t, language } = useTranslation();
  const [petFilter, setPetFilter] = useState<string | null>(null);

  const petColors = useMemo(() => {
    const palette = [colors.primary[500], colors.teal[500], colors.violet[500], colors.warning, colors.success];
    return new Map(pets.map((p, i) => [p.id, palette[i % palette.length]]));
  }, [pets, colors]);

  const entries = useMemo(
    () => buildFamilyLog(pets).filter((e) => !petFilter || e.petId === petFilter),
    [pets, petFilter],
  );
  const days = useMemo(() => {
    const groups: Array<{ key: string; items: FamilyLogEntry[] }> = [];
    for (const e of entries) {
      const last = groups[groups.length - 1];
      if (last && last.key === e.dayKey) last.items.push(e); else groups.push({ key: e.dayKey, items: [e] });
    }
    return groups;
  }, [entries]);

  const describe = (e: FamilyLogEntry) => {
    switch (e.kind) {
      case 'food': return t('logFoodEntry').replace('{grams}', String(e.amount ?? 0));
      case 'water': return t('logWaterEntry').replace('{n}', String(e.amount ?? 1));
      case 'medication': return t('logMedEntry').replace('{name}', e.name ?? '');
      case 'care': return t('logCareEntry').replace('{name}', e.name ?? '');
      case 'vaccine': return t('logVaccineEntry').replace('{name}', e.name ?? '');
    }
  };

  const who = (e: FamilyLogEntry) => (e.by ? (e.by === memberName ? t('byYou') : e.by) : null);

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      {householdCode ? (
        <View style={styles.syncRow}>
          <Ionicons name={isCloudSyncConfigured() ? 'sync-outline' : 'cloud-offline-outline'} size={16} color={colors.teal[500]} />
          <Typography variant="caption" style={{ color: colors.subtext, marginLeft: 6 }}>
            {t('autoSyncOn')}
            {lastSyncedAt ? ` · ${t('lastSyncLabel').replace('{time}', formatLocalizedDate(lastSyncedAt, 'HH:mm', language))}` : ''}
          </Typography>
        </View>
      ) : (
        <Card style={[styles.hint, { backgroundColor: colors.teal[100] }]}>
          <Typography style={{ color: colors.text, marginBottom: 10 }}>{t('familyLogHint')}</Typography>
          <Button title={t('openFamilySetup')} variant="secondary" onPress={() => navigation.navigate('FamilySync')} />
        </Card>
      )}

      {pets.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {[{ id: null as string | null, name: t('allPetsFilter') }, ...pets.map((p) => ({ id: p.id as string | null, name: p.name }))].map((p) => {
            const on = petFilter === p.id;
            return (
              <Pressable key={p.id ?? 'all'} onPress={() => setPetFilter(p.id)} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={[styles.chip, { backgroundColor: on ? colors.text : colors.card, borderColor: on ? colors.text : colors.border }]}>
                {p.id && <View style={[styles.dot, { backgroundColor: petColors.get(p.id) }]} />}
                <Typography style={{ color: on ? colors.background : colors.subtext, fontWeight: '600', fontSize: 13 }}>{p.name}</Typography>
              </Pressable>
            );
          })}
        </ScrollView>
      )}

      {days.length === 0 && (
        <Typography style={{ color: colors.subtext, textAlign: 'center', marginTop: 24 }}>{t('familyLogEmpty')}</Typography>
      )}

      {days.map((day) => (
        <View key={day.key} style={{ marginBottom: 14 }}>
          <Typography variant="caption" style={[styles.dayLabel, { color: colors.subtext }]} accessibilityRole="header">
            {formatLocalizedDate(`${day.key}T12:00:00`, 'EEEE, d MMMM', language)}
          </Typography>
          <Card style={styles.dayCard}>
            {day.items.map((e, i) => {
              const color = petColors.get(e.petId) ?? colors.primary[500];
              const actor = who(e);
              return (
                <View key={e.id} style={[styles.row, { borderBottomColor: colors.border, borderBottomWidth: i < day.items.length - 1 ? 1 : 0 }]}>
                  <View style={[styles.icon, { backgroundColor: `${color}1F` }]}>
                    <Ionicons name={KIND_ICON[e.kind] as any} size={17} color={color} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Typography style={{ color: colors.text, fontWeight: '600' }} numberOfLines={1}>
                      {e.petName} · {describe(e)}
                    </Typography>
                    {actor ? <Typography variant="caption" style={{ color: colors.subtext }}>{actor}</Typography> : null}
                  </View>
                  <Typography variant="caption" style={{ color: colors.subtext }}>{formatLocalizedDate(e.at, 'HH:mm', language)}</Typography>
                </View>
              );
            })}
          </Card>
        </View>
      ))}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  syncRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  hint: { padding: 16, marginBottom: 14 },
  chips: { gap: 8, paddingBottom: 12 },
  chip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  dot: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  dayLabel: { fontSize: 12, fontWeight: '700', letterSpacing: 0.4, marginBottom: 6 },
  dayCard: { paddingHorizontal: 14, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
  icon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
