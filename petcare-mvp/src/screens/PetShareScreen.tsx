import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Share, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { useShareStore, PetShareRecord } from '../store/shareStore';
import { AppSwitch } from '../components/AppSwitch';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { QRCode } from '../components/QRCode';
import { useTheme } from '../context/ThemeContext';
import { useTranslation, TranslationKey } from '../i18n';
import { formatLocalizedDate } from '../utils/dateUtils';
import { confirmAction } from '../utils/confirm';
import {
  buildSharePayload, createPetShare, DEFAULT_SHARE_SECTIONS, isPetShareConfigured, revokePetShare,
  shareLink, ShareSection, SHARE_DURATIONS_HOURS, SHARE_SECTIONS,
} from '../services/PetShareService';

type Props = NativeStackScreenProps<RootStackParamList, 'PetShare'>;

const SECTION_LABEL: Record<ShareSection, TranslationKey> = {
  basics: 'secBasics', vaccines: 'secVaccines', medications: 'secMedications',
  health: 'secHealth', vet: 'secVet', emergency: 'secEmergency',
};
const DURATION_LABEL: Record<number, TranslationKey> = { 1: 'dur1h', 24: 'dur24h', 168: 'dur7d' };

export const PetShareScreen: React.FC<Props> = ({ route }) => {
  const { petId } = route.params;
  const pet = usePetStore((s) => s.pets.find((p) => p.id === petId));
  const allShares = useShareStore((s) => s.shares);
  const addShare = useShareStore((s) => s.addShare);
  const markRevoked = useShareStore((s) => s.markRevoked);
  const prune = useShareStore((s) => s.prune);
  const { colors } = useTheme();
  const { t, language } = useTranslation();

  const [sections, setSections] = useState<Set<ShareSection>>(new Set(DEFAULT_SHARE_SECTIONS));
  const [hours, setHours] = useState<number>(24);
  const [busy, setBusy] = useState(false);
  const [shownToken, setShownToken] = useState<string | null>(null);
  const configured = isPetShareConfigured();

  useEffect(() => { prune(); }, [prune]);

  const shares = useMemo(() => allShares.filter((s) => s.petId === petId), [allShares, petId]);
  const shown = shares.find((s) => s.token === shownToken) ?? null;

  if (!pet) return null;

  const when = (iso: string) => formatLocalizedDate(iso, 'd MMM HH:mm', language);
  const isOpen = (s: PetShareRecord) => !s.revokedAt && new Date(s.expiresAt).getTime() > Date.now();

  const toggle = (sec: ShareSection) => setSections((prev) => {
    const next = new Set(prev);
    if (next.has(sec)) next.delete(sec); else next.add(sec);
    return next;
  });

  const create = async () => {
    if (!configured || busy) return;
    setBusy(true);
    try {
      const chosen = SHARE_SECTIONS.filter((s) => sections.has(s));
      const result = await createPetShare(buildSharePayload(pet, chosen), hours);
      if (!result.ok) {
        Alert.alert(t('shareCard'), result.reason === 'too_many' ? t('shareTooMany') : t('shareFailed'));
        return;
      }
      addShare({ token: result.token, petId, petName: pet.name, sections: chosen, createdAt: new Date().toISOString(), expiresAt: result.expiresAt });
      setShownToken(result.token);
    } catch {
      Alert.alert(t('shareCard'), t('shareFailed'));
    } finally {
      setBusy(false);
    }
  };

  const sendLink = (s: PetShareRecord) => {
    const link = shareLink(s.token);
    if (!link) return;
    Share.share({ message: t('shareMessage').replace('{pet}', s.petName).replace('{time}', when(s.expiresAt)).replace('{link}', link) }).catch(() => {});
  };

  const revoke = (s: PetShareRecord) => {
    confirmAction({
      title: t('revokeCard'), message: t('revokeConfirm'), confirmLabel: t('revokeCard'), cancelLabel: t('cancel'), destructive: true,
      onConfirm: async () => {
        try {
          await revokePetShare(s.token);
          markRevoked(s.token);
          if (shownToken === s.token) setShownToken(null);
        } catch {
          Alert.alert(t('shareCard'), t('shareFailed'));
        }
      },
    });
  };

  const statusText = (s: PetShareRecord) => (s.revokedAt ? t('cardRevoked') : isOpen(s) ? t('cardExpires').replace('{time}', when(s.expiresAt)) : t('cardExpired'));

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={[styles.note, { backgroundColor: colors.teal[100] }]}>
        <Ionicons name="lock-closed-outline" size={18} color={colors.teal[500]} />
        <Typography style={{ color: colors.text, flex: 1, marginLeft: 8, fontSize: 13 }}>{t('shareCardIntro')}</Typography>
      </View>

      {shown && isOpen(shown) && shareLink(shown.token) && (
        <Card style={[styles.qrCard, { backgroundColor: colors.card }]}>
          <View style={styles.qrFrame}>
            <QRCode value={shareLink(shown.token) as string} size={220} accessibilityLabel={t('scanToOpen').replace('{pet}', shown.petName)} />
          </View>
          <Typography variant="heading" style={{ color: colors.text, marginTop: 12 }}>{shown.petName}</Typography>
          <Typography variant="caption" style={{ color: colors.subtext, marginBottom: 12 }}>{statusText(shown)}</Typography>
          <View style={styles.row2}>
            <Button title={t('shareLinkBtn')} style={{ flex: 1 }} onPress={() => sendLink(shown)} />
            <View style={{ width: 10 }} />
            <Button title={t('revokeCard')} variant="secondary" style={{ flex: 1 }} onPress={() => revoke(shown)} />
          </View>
        </Card>
      )}

      <Card style={styles.section}>
        <Typography variant="caption" style={[styles.label, { color: colors.subtext }]} accessibilityRole="header">{t('shareWhat')}</Typography>
        {SHARE_SECTIONS.map((sec) => (
          <View key={sec} style={[styles.switchRow, { borderBottomColor: colors.border }]}>
            <Typography style={{ color: colors.text, flex: 1 }}>{t(SECTION_LABEL[sec])}</Typography>
            <AppSwitch value={sections.has(sec)} onValueChange={() => toggle(sec)} accessibilityLabel={t(SECTION_LABEL[sec])} />
          </View>
        ))}
        <Typography variant="caption" style={[styles.label, { color: colors.subtext, marginTop: 14 }]}>{t('shareFor')}</Typography>
        <View style={styles.chips}>
          {SHARE_DURATIONS_HOURS.map((h) => {
            const on = hours === h;
            return (
              <Pressable key={h} onPress={() => setHours(h)} accessibilityRole="button" accessibilityState={{ selected: on }}
                style={[styles.chip, { backgroundColor: on ? colors.text : colors.card, borderColor: on ? colors.text : colors.border }]}>
                <Typography style={{ color: on ? colors.background : colors.subtext, fontWeight: '600', fontSize: 13 }}>{t(DURATION_LABEL[h])}</Typography>
              </Pressable>
            );
          })}
        </View>
        {!configured && (
          <Typography variant="caption" style={{ color: colors.warning, marginTop: 12 }}>{t('shareNotConfigured')}</Typography>
        )}
        <Button title={t('createCard')} onPress={create} disabled={!configured || busy || sections.size === 0} style={{ marginTop: 14 }} />
      </Card>

      {shares.length > 0 && (
        <Card style={styles.section}>
          <Typography variant="caption" style={[styles.label, { color: colors.subtext }]} accessibilityRole="header">{t('activeCards')}</Typography>
          {shares.map((s, i) => (
            <View key={s.token} style={[styles.shareRow, { borderBottomColor: colors.border, borderBottomWidth: i < shares.length - 1 ? 1 : 0 }]}>
              <Pressable style={{ flex: 1 }} disabled={!isOpen(s)} onPress={() => setShownToken(s.token)} accessibilityRole="button">
                <Typography style={{ color: isOpen(s) ? colors.text : colors.subtext, fontWeight: '600' }}>
                  {s.sections.map((sec) => t(SECTION_LABEL[sec]).split(' (')[0]).join(', ')}
                </Typography>
                <Typography variant="caption" style={{ color: colors.subtext }}>{statusText(s)}</Typography>
              </Pressable>
              {isOpen(s) && (
                <Pressable onPress={() => revoke(s)} accessibilityRole="button" accessibilityLabel={t('revokeCard')} hitSlop={8}>
                  <Typography style={{ color: colors.error, fontWeight: '600', fontSize: 13 }}>{t('revokeCard')}</Typography>
                </Pressable>
              )}
            </View>
          ))}
        </Card>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  note: { flexDirection: 'row', padding: 12, borderRadius: 14, marginBottom: 12 },
  qrCard: { alignItems: 'center', padding: 18, marginBottom: 12 },
  qrFrame: { padding: 10, backgroundColor: '#FFFFFF', borderRadius: 16 },
  row2: { flexDirection: 'row', alignSelf: 'stretch' },
  section: { padding: 14, marginBottom: 12 },
  label: { fontSize: 12, fontWeight: '700', letterSpacing: 0.5, marginBottom: 4 },
  switchRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  chips: { flexDirection: 'row', gap: 8, marginTop: 4 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
  shareRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10 },
});
