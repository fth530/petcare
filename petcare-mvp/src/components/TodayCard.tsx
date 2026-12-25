import React, { useMemo, useState } from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Card } from './Card';
import { Typography } from './Typography';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { Pet, Supply } from '../types/PetCare';
import { usePetStore } from '../store/petStore';
import { buildTodayItems, TodayItem } from '../utils/todayItems';
import { lowSupplies } from '../utils/supplies';

interface TodayCardProps {
  pets: Pet[];
  onOpenPet: (petId: string) => void;
  onOpenVaccine?: (petId: string, eventId: string) => void;
  /** Supplies to warn about when they are running low. */
  supplies?: Supply[];
  onOpenSupplies?: () => void;
  /** Called after a quick log so callers can sync or warn. */
  onLogged?: (item: TodayItem) => void;
  /** Lets a caller veto a food log (e.g. a double-feeding warning). Return false to stop. */
  beforeFoodLog?: (pet: Pet, grams: number, proceed: () => void) => boolean;
  /** Open rows shown before a "show more" link; all rows when left out. */
  maxOpen?: number;
  now?: Date;
}

/** Several vaccines due for one pet become one row that opens the plan, so the card stays short. */
export function groupVaccines(items: TodayItem[]): TodayItem[] {
  const vax = items.filter((i) => i.kind === 'vaccine');
  if (vax.length <= 1) return items;
  const first = vax.reduce((a, b) => ((a.daysUntil ?? 0) <= (b.daysUntil ?? 0) ? a : b));
  const grouped: TodayItem = { ...first, id: `vac-${first.petId}-group`, count: vax.length };
  return [...items.filter((i) => i.kind !== 'vaccine'), grouped];
}

const ICONS: Record<TodayItem['kind'], string> = {
  food: 'restaurant-outline', water: 'water-outline', medication: 'medkit-outline',
  care: 'checkmark-circle-outline', vaccine: 'shield-checkmark-outline', supply: 'cube-outline',
};

export const TodayCard: React.FC<TodayCardProps> = ({ pets, onOpenPet, onOpenVaccine, supplies, onOpenSupplies, onLogged, beforeFoodLog, now, maxOpen }) => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const addFoodLog = usePetStore((s) => s.addFoodLog);
  const addWaterLog = usePetStore((s) => s.addWaterLog);
  const logMedicationDose = usePetStore((s) => s.logMedicationDose);
  const markCareTaskDone = usePetStore((s) => s.markCareTaskDone);
  const [showDone, setShowDone] = useState(false);
  const [showAllOpen, setShowAllOpen] = useState(false);

  const items = useMemo(() => {
    const at = now ?? new Date();
    const supplyItems: TodayItem[] = lowSupplies(supplies ?? [], pets, at).map(({ supply, daysLeft }) => ({
      id: `supply-${supply.id}`, petId: supply.petId ?? '', petName: pets.find((p) => p.id === supply.petId)?.name ?? '',
      kind: 'supply', done: false, refId: supply.id, title: supply.name, daysUntil: daysLeft,
    }));
    return [...pets.flatMap((p) => groupVaccines(buildTodayItems(p, at))), ...supplyItems];
  }, [pets, supplies, now]);
  const open = items.filter((i) => !i.done);
  const done = items.filter((i) => i.done);
  const multiPet = pets.length > 1;
  const visibleOpen = maxOpen !== undefined && !showAllOpen ? open.slice(0, maxOpen) : open;
  const hiddenOpen = open.length - visibleOpen.length;

  if (items.length === 0) return null;

  const tick = () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});

  const act = (item: TodayItem) => {
    const date = new Date().toISOString();
    const pet = pets.find((p) => p.id === item.petId);
    switch (item.kind) {
      case 'food': {
        const grams = item.suggestedGrams ?? 100;
        const run = () => { addFoodLog(item.petId, { date, amountGrams: grams }); tick(); onLogged?.(item); };
        if (pet && beforeFoodLog && beforeFoodLog(pet, grams, run) === false) return;
        run();
        return;
      }
      case 'water': addWaterLog(item.petId, { date, servings: 1 }); break;
      case 'medication': if (item.refId) logMedicationDose(item.petId, item.refId); break;
      case 'care': if (item.refId) markCareTaskDone(item.petId, item.refId); break;
      case 'vaccine':
        if (item.refId && onOpenVaccine) onOpenVaccine(item.petId, item.refId); else onOpenPet(item.petId);
        return;
      case 'supply':
        onOpenSupplies?.();
        return;
    }
    tick();
    onLogged?.(item);
  };

  const label = (item: TodayItem): string => {
    switch (item.kind) {
      case 'food': return `${t('food')} · ${item.progress}/${item.target} g`;
      case 'water': return `${t('water')} · ${item.progress}/${item.target}`;
      case 'medication': {
        const name = item.title ?? t('medDue');
        return item.target ? `${name} · ${item.progress}/${item.target}` : name;
      }
      case 'care': return item.title ?? t('careItem');
      case 'supply': return t('lowStockTitle').replace('{name}', item.title ?? '');
      case 'vaccine': return item.count ? t('vaccinesDueCount').replace('{n}', String(item.count)) : (item.title ?? '');
    }
  };

  const sub = (item: TodayItem): string | null => {
    if (item.kind === 'supply') {
      return item.daysUntil === 0 ? t('runOut') : t('daysLeftN').replace('{n}', String(item.daysUntil));
    }
    if (item.kind !== 'vaccine' || item.count) return multiPet ? item.petName : null;
    const status = (item.daysUntil ?? 0) < 0 ? t('vaccineOverdue') : t('vaccineDueSoon');
    return multiPet ? `${item.petName} · ${status}` : status;
  };

  const actionLabel = (item: TodayItem): string => {
    switch (item.kind) {
      case 'food': return `+${item.suggestedGrams} g`;
      case 'water': return '+1';
      case 'medication': return t('actionGave');
      case 'care': return t('actionDone');
      case 'vaccine': return t('actionView');
      case 'supply': return t('actionView');
    }
  };

  const tint = (item: TodayItem) =>
    item.kind === 'water' ? colors.teal[500]
      : item.kind === 'vaccine' ? ((item.daysUntil ?? 0) < 0 ? colors.error : colors.violet[500])
      : item.kind === 'medication' ? colors.violet[500]
      : item.kind === 'care' ? colors.success
      : item.kind === 'supply' ? ((item.daysUntil ?? 0) === 0 ? colors.error : colors.warning)
      : colors.primary[500];

  const outlined = (item: TodayItem) => item.kind === 'vaccine' || item.kind === 'supply';

  const renderRow = (item: TodayItem, isLast: boolean) => {
    const color = tint(item);
    const subtitle = sub(item);
    return (
      <View key={item.id} style={[styles.row, { borderBottomColor: colors.border, borderBottomWidth: 0, paddingBottom: isLast ? 4 : 10 }]}>
        <View style={[styles.icon, { backgroundColor: `${color}1F` }]}>
          <Ionicons name={(item.done ? 'checkmark' : ICONS[item.kind]) as any} size={21} color={item.done ? colors.success : color} />
        </View>
        <Pressable style={{ flex: 1 }} onPress={() => (item.kind === 'supply' ? onOpenSupplies?.() : onOpenPet(item.petId))} accessibilityRole="button" accessibilityLabel={`${item.petName}, ${label(item)}`}>
          <Typography style={{ color: item.done ? colors.subtext : colors.text, fontWeight: '500', fontSize: 16 }} numberOfLines={1}>{label(item)}</Typography>
          {subtitle ? <Typography variant="caption" style={{ color: colors.subtext }} numberOfLines={1}>{subtitle}</Typography> : null}
        </Pressable>
        {!item.done && (
          <Pressable
            onPress={() => act(item)}
            style={[styles.action, { backgroundColor: outlined(item) ? colors.card : colors.soft, borderColor: outlined(item) ? colors.border : colors.soft }]}
            accessibilityRole="button"
            accessibilityLabel={`${actionLabel(item)} ${item.petName} ${label(item)}`}
          >
            <Typography style={{ color: colors.text, fontWeight: '600', fontSize: 14 }}>{actionLabel(item)}</Typography>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <Card style={[styles.card, { backgroundColor: colors.card }]}>
      <View style={styles.header}>
        <Typography variant="heading" style={{ color: colors.text, fontSize: 22, fontWeight: '700' }} accessibilityRole="header">{t('today')}</Typography>
        <Typography variant="caption" style={{ color: open.length ? colors.primary[700] : colors.success, fontWeight: '600' }}>
          {open.length ? t('todayLeft').replace('{count}', String(open.length)) : t('todayAllDone')}
        </Typography>
      </View>
      {visibleOpen.map((item, i) => renderRow(item, i === visibleOpen.length - 1 && !hiddenOpen && !(showDone && done.length)))}
      {(hiddenOpen > 0 || (showAllOpen && maxOpen !== undefined && open.length > maxOpen)) && (
        <Pressable onPress={() => setShowAllOpen((v) => !v)} style={styles.doneToggle} accessibilityRole="button">
          <Ionicons name={showAllOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.primary[700]} />
          <Typography variant="caption" style={{ color: colors.primary[700], marginLeft: 4, fontWeight: '600' }}>
            {showAllOpen ? t('showLess') : t('showMoreN').replace('{n}', String(hiddenOpen))}
          </Typography>
        </Pressable>
      )}
      {done.length > 0 && (
        <Pressable onPress={() => setShowDone((v) => !v)} style={styles.doneToggle} accessibilityRole="button">
          <Ionicons name={showDone ? 'chevron-up' : 'chevron-down'} size={14} color={colors.subtext} />
          <Typography variant="caption" style={{ color: colors.subtext, marginLeft: 4 }}>
            {t('todayDoneCount').replace('{count}', String(done.length))}
          </Typography>
        </Pressable>
      )}
      {showDone && done.map((item, i) => renderRow(item, i === done.length - 1))}
    </Card>
  );
};

const styles = StyleSheet.create({
  // No side margin: the screen's own padding lines it up with the cards above and below it.
  card: { marginBottom: 28, padding: 22, borderRadius: styling.radius.xl },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 14 },
  icon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  action: { minWidth: 72, minHeight: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  doneToggle: { flexDirection: 'row', alignItems: 'center', minHeight: 40, paddingTop: 6 },
});
