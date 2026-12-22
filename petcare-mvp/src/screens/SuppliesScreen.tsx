import React, { useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Modal } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { Supply } from '../types/PetCare';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { TextInput } from '../components/TextInput';
import { ProgressBar } from '../components/ProgressBar';
import { useTheme } from '../context/ThemeContext';
import { useTranslation, TranslationKey } from '../i18n';
import { daysLeft, DEFAULT_WARN_DAYS } from '../utils/supplies';
import { confirmAction } from '../utils/confirm';
import { parseDecimal } from '../utils/numbers';

type Props = NativeStackScreenProps<RootStackParamList, 'Supplies'>;

const KINDS: Array<{ kind: Supply['kind']; key: TranslationKey; icon: string }> = [
  { kind: 'food', key: 'supplyKindFood', icon: 'restaurant-outline' },
  { kind: 'litter', key: 'supplyKindLitter', icon: 'cube-outline' },
  { kind: 'medicine', key: 'supplyKindMedicine', icon: 'medkit-outline' },
  { kind: 'other', key: 'supplyKindOther', icon: 'pricetag-outline' },
];

interface Draft {
  id?: string; name: string; kind: Supply['kind']; unit: Supply['unit']; quantity: string;
  dailyUse: string; warnDays: string; petId?: string; medicationId?: string;
}

const emptyDraft = (petId?: string): Draft => ({
  name: '', kind: 'food', unit: 'g', quantity: '', dailyUse: '', warnDays: String(DEFAULT_WARN_DAYS), petId,
});

export const SuppliesScreen: React.FC<Props> = ({ route }) => {
  const supplies = usePetStore((s) => s.supplies ?? []);
  const pets = usePetStore((s) => s.pets);
  const addSupply = usePetStore((s) => s.addSupply);
  const updateSupply = usePetStore((s) => s.updateSupply);
  const deleteSupply = usePetStore((s) => s.deleteSupply);
  const restockSupply = usePetStore((s) => s.restockSupply);
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [restockFor, setRestockFor] = useState<Supply | null>(null);
  const [restockAmount, setRestockAmount] = useState('');

  const rows = useMemo(
    () => supplies.map((s) => ({ s, left: daysLeft(s, pets) }))
      .sort((a, b) => (a.left ?? 9999) - (b.left ?? 9999)),
    [supplies, pets],
  );

  const unitLabel = (u: Supply['unit']) => (u === 'g' ? 'g' : t('unitPieces'));
  const draftPet = draft?.petId ? pets.find((p) => p.id === draft.petId) : undefined;

  const save = () => {
    if (!draft) return;
    const quantity = parseDecimal(draft.quantity);
    if (!draft.name.trim() || isNaN(quantity) || quantity < 0) return;
    const dailyUse = parseDecimal(draft.dailyUse);
    const warnDays = parseInt(draft.warnDays, 10);
    const data = {
      name: draft.name.trim(), kind: draft.kind, unit: draft.unit, quantity,
      dailyUse: !isNaN(dailyUse) && dailyUse > 0 ? dailyUse : undefined,
      warnDays: !isNaN(warnDays) && warnDays >= 0 ? warnDays : DEFAULT_WARN_DAYS,
      petId: draft.petId, medicationId: draft.kind === 'medicine' ? draft.medicationId : undefined,
    };
    if (draft.id) updateSupply(draft.id, data); else addSupply(data);
    setDraft(null);
  };

  const confirmDelete = (s: Supply) => {
    confirmAction({ title: s.name, message: t('deleteSupplyConfirm'), confirmLabel: t('delete'), cancelLabel: t('cancel'), destructive: true, onConfirm: () => deleteSupply(s.id) });
  };

  const chip = (selected: boolean, labelText: string, onPress: () => void, key: string) => (
    <Pressable key={key} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected }}
      style={[styles.chip, { backgroundColor: selected ? colors.text : colors.card, borderColor: selected ? colors.text : colors.border }]}>
      <Typography style={{ color: selected ? colors.background : colors.subtext, fontWeight: '600', fontSize: 13 }}>{labelText}</Typography>
    </Pressable>
  );

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <Button title={t('addSupply')} onPress={() => setDraft(emptyDraft(route.params?.petId))} style={{ marginBottom: 14 }} />

      {rows.length === 0 && (
        <Typography style={{ color: colors.subtext, textAlign: 'center', marginTop: 16 }}>{t('stockEmpty')}</Typography>
      )}

      {rows.map(({ s, left }) => {
        const kind = KINDS.find((k) => k.kind === s.kind)!;
        const low = left !== null && left <= s.warnDays;
        const color = left === 0 ? colors.error : low ? colors.warning : colors.teal[500];
        const pet = s.petId ? pets.find((p) => p.id === s.petId) : undefined;
        const status = left === null ? t('unknownUse') : left === 0 ? t('runOut') : t('daysLeftN').replace('{n}', String(left));
        const auto = s.kind === 'food' && s.petId && !s.dailyUse ? t('autoFromFood') : s.medicationId ? t('autoFromDoses') : null;
        return (
          <Card key={s.id} style={styles.card}>
            <View style={styles.cardTop}>
              <View style={[styles.icon, { backgroundColor: `${color}1F` }]}>
                <Ionicons name={kind.icon as any} size={20} color={color} />
              </View>
              <Pressable style={{ flex: 1 }} onPress={() => setDraft({
                id: s.id, name: s.name, kind: s.kind, unit: s.unit, quantity: String(s.quantity),
                dailyUse: s.dailyUse ? String(s.dailyUse) : '', warnDays: String(s.warnDays), petId: s.petId, medicationId: s.medicationId,
              })} accessibilityRole="button" accessibilityLabel={`${t('edit')} ${s.name}`}>
                <Typography style={{ color: colors.text, fontWeight: '700' }}>{s.name}</Typography>
                <Typography variant="caption" style={{ color: colors.subtext }}>
                  {t(kind.key)}{pet ? ` · ${pet.name}` : ''} · {s.quantity} {unitLabel(s.unit)}
                </Typography>
              </Pressable>
              <Pressable onPress={() => confirmDelete(s)} accessibilityRole="button" accessibilityLabel={`${t('delete')} ${s.name}`} hitSlop={8}>
                <Ionicons name="trash-outline" size={18} color={colors.subtext} />
              </Pressable>
            </View>
            <ProgressBar progress={left === null ? 0 : Math.min(left / Math.max(s.warnDays * 3, 1), 1)} color={color} style={{ marginTop: 12 }} />
            <View style={styles.cardBottom}>
              <View style={{ flex: 1 }}>
                <Typography style={{ color, fontWeight: '700', fontSize: 13 }}>{status}</Typography>
                {auto ? <Typography variant="caption" style={{ color: colors.subtext, fontSize: 11 }}>{auto}</Typography> : null}
              </View>
              <Pressable onPress={() => { setRestockFor(s); setRestockAmount(''); }} style={[styles.restock, { backgroundColor: colors.primary[100] }]}
                accessibilityRole="button" accessibilityLabel={`${t('restock')} ${s.name}`}>
                <Ionicons name="add" size={16} color={colors.primary[700]} />
                <Typography style={{ color: colors.primary[700], fontWeight: '700', fontSize: 13, marginLeft: 2 }}>{t('restock')}</Typography>
              </Pressable>
            </View>
          </Card>
        );
      })}

      <Modal visible={Boolean(draft)} transparent animationType="slide" onRequestClose={() => setDraft(null)}>
        <View style={styles.overlay}>
          <ScrollView style={[styles.sheet, { backgroundColor: colors.card }]} contentContainerStyle={{ paddingBottom: 24 }}>
            {draft && (
              <>
                <Typography variant="heading" style={{ color: colors.text, marginBottom: 12 }}>{draft.id ? t('edit') : t('addSupply')}</Typography>
                <TextInput label={t('supplyName')} value={draft.name} onChangeText={(v) => setDraft({ ...draft, name: v })} accessibilityLabel={t('supplyName')} />
                <View style={styles.chips}>
                  {KINDS.map((k) => chip(draft.kind === k.kind, t(k.key), () => setDraft({ ...draft, kind: k.kind, unit: k.kind === 'food' || k.kind === 'litter' ? 'g' : 'pcs' }), k.kind))}
                </View>
                <View style={styles.chips}>
                  {chip(draft.unit === 'g', t('unitGrams'), () => setDraft({ ...draft, unit: 'g' }), 'g')}
                  {chip(draft.unit === 'pcs', t('unitPieces'), () => setDraft({ ...draft, unit: 'pcs' }), 'pcs')}
                </View>
                <TextInput label={`${t('quantityLeft')} (${unitLabel(draft.unit)})`} keyboardType="numeric" value={draft.quantity}
                  onChangeText={(v) => setDraft({ ...draft, quantity: v })} accessibilityLabel={t('quantityLeft')} />
                <Typography variant="caption" style={[styles.fieldLabel, { color: colors.subtext }]}>{t('linkPet')}</Typography>
                <View style={styles.chips}>
                  {chip(!draft.petId, t('noneOption'), () => setDraft({ ...draft, petId: undefined, medicationId: undefined }), 'none')}
                  {pets.map((p) => chip(draft.petId === p.id, p.name, () => setDraft({ ...draft, petId: p.id, medicationId: undefined }), p.id))}
                </View>
                {draft.kind === 'medicine' && draftPet && draftPet.medications.length > 0 && (
                  <>
                    <Typography variant="caption" style={[styles.fieldLabel, { color: colors.subtext }]}>{t('linkMedication')}</Typography>
                    <View style={styles.chips}>
                      {chip(!draft.medicationId, t('noneOption'), () => setDraft({ ...draft, medicationId: undefined }), 'm-none')}
                      {draftPet.medications.map((m) => chip(draft.medicationId === m.id, m.name, () => setDraft({ ...draft, medicationId: m.id, unit: 'pcs' }), m.id))}
                    </View>
                  </>
                )}
                <TextInput label={t('dailyUseOptional')} keyboardType="numeric" value={draft.dailyUse}
                  onChangeText={(v) => setDraft({ ...draft, dailyUse: v })} accessibilityLabel={t('dailyUseOptional')} />
                <TextInput label={t('warnDaysLabel')} keyboardType="numeric" value={draft.warnDays}
                  onChangeText={(v) => setDraft({ ...draft, warnDays: v })} accessibilityLabel={t('warnDaysLabel')} />
                <View style={styles.sheetBtns}>
                  <Button title={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setDraft(null)} />
                  <View style={{ width: 12 }} />
                  <Button title={t('save')} style={{ flex: 1 }} onPress={save} />
                </View>
              </>
            )}
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={Boolean(restockFor)} transparent animationType="fade" onRequestClose={() => setRestockFor(null)}>
        <View style={[styles.overlay, { justifyContent: 'center', padding: 24 }]}>
          <View style={[styles.dialog, { backgroundColor: colors.card }]}>
            <Typography variant="heading" style={{ color: colors.text, marginBottom: 12 }}>{restockFor?.name}</Typography>
            <TextInput label={`${t('restockAmount')} (${restockFor ? unitLabel(restockFor.unit) : ''})`} keyboardType="numeric"
              value={restockAmount} onChangeText={setRestockAmount} accessibilityLabel={t('restockAmount')} />
            <View style={styles.sheetBtns}>
              <Button title={t('cancel')} variant="secondary" style={{ flex: 1 }} onPress={() => setRestockFor(null)} />
              <View style={{ width: 12 }} />
              <Button title={t('save')} style={{ flex: 1 }} onPress={() => {
                const n = parseDecimal(restockAmount);
                if (restockFor && !isNaN(n) && n > 0) restockSupply(restockFor.id, n);
                setRestockFor(null);
              }} />
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 48 },
  card: { padding: 14, marginBottom: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
  icon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  restock: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12 },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { maxHeight: '88%', padding: 20, borderTopLeftRadius: 22, borderTopRightRadius: 22 },
  dialog: { padding: 20, borderRadius: 22 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  fieldLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  sheetBtns: { flexDirection: 'row', marginTop: 14 },
});
