import React, { useCallback, useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, ActivityIndicator, Linking, Platform, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList, ProReason } from '../navigation/RootNavigator';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { PeekingPet } from '../components/PetArt';
import { useTones } from '../hooks/usePetTone';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { isDocumentAiEnabled } from '../config/features';
import { useTranslation } from '../i18n';
import type { TranslationKey } from '../i18n/translations';
import { fill } from '../i18n/translate';
import { getProOffers, isPurchasesAvailable, purchasePro, restorePro, ProOffer, ProPeriod } from '../services/PurchaseService';
import { useProStore } from '../store/proStore';
import { useIsPro } from '../hooks/useProSync';
import { formatDueDate } from '../utils/dateUtils';
import { privacyPolicyUrl, termsUrl } from '../config/legal';

type Props = NativeStackScreenProps<RootStackParamList, 'Pro'>;

/** Legal links: the owner's own pages from the build settings; Apple's standard terms as fallback on iOS. */
export function legalLinks(os: string = Platform.OS, language: string = 'en'): { terms: string | null; privacy: string | null } {
  return { terms: termsUrl(os), privacy: privacyPolicyUrl(language) };
}

const PLAN_LABEL: Record<ProPeriod, TranslationKey> = {
  weekly: 'planWeekly', monthly: 'planMonthly', two_months: 'plan2Months', three_months: 'plan3Months',
  six_months: 'plan6Months', annual: 'planAnnual', lifetime: 'planLifetime', other: 'planOther',
};

export function priceLine(offer: ProOffer, t: (k: TranslationKey) => string): string {
  const price = { price: offer.priceString };
  switch (offer.period) {
    case 'weekly': return fill(t('perWeek'), price);
    case 'monthly': return fill(t('perMonth'), price);
    case 'two_months': return fill(t('perPeriod'), { ...price, n: 2 });
    case 'three_months': return fill(t('perPeriod'), { ...price, n: 3 });
    case 'six_months': return fill(t('perPeriod'), { ...price, n: 6 });
    case 'annual': return fill(t('perYear'), price);
    case 'lifetime': return fill(t('oneTime'), price);
    default: return offer.priceString;
  }
}

const REASON_TEXT: Record<ProReason, TranslationKey> = {
  pets: 'proLimitPets',
  pdf: 'proLimitPdf',
  ai: 'proLimitAi',
  scan: 'proLimitScan',
  family: 'proLimitFamily',
  photos: 'proLimitPhotos',
};

// Document reading is listed only while it is switched on (see config/features).
const proFeatures = (): TranslationKey[] => [
  'proFeatPets', 'proFeatAi', ...(isDocumentAiEnabled() ? (['proFeatScan'] as TranslationKey[]) : []), 'proFeatPdf', 'proFeatFamily', 'proFeatPhotos',
];

export const ProScreen: React.FC<Props> = ({ route, navigation }) => {
  const { colors } = useTheme();
  const tone = useTones()[1];
  const { t, language } = useTranslation();
  const isPro = useIsPro();
  const expiresAt = useProStore((s) => s.expiresAt);
  const willRenew = useProStore((s) => s.willRenew);
  const setFromStore = useProStore((s) => s.setFromStore);
  const available = isPurchasesAvailable();
  const [offers, setOffers] = useState<ProOffer[] | null>(available ? null : []);
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const reason = route.params?.reason;
  const links = legalLinks(Platform.OS, language);

  const load = useCallback(() => {
    if (!available) return;
    setOffers(null);
    getProOffers().then((list) => {
      setOffers(list);
      const preferred = list.find((o) => o.period === 'annual') ?? list[0];
      setSelected(preferred ? preferred.id : null);
    });
  }, [available]);

  useEffect(() => { load(); }, [load]);

  const buy = async () => {
    if (!selected) return;
    setBusy(true); setNote(null);
    const result = await purchasePro(selected);
    setBusy(false);
    if (result.status === 'purchased') {
      // Pro is granted only from the store's answer, never from the tap itself.
      setFromStore(result.pro);
      if (result.pro.isPro) navigation.goBack();
      else setNote(t('proPending'));
    } else if (result.status === 'pending') setNote(t('proPending'));
    else if (result.status === 'error') setNote(t('proPurchaseFailed'));
    else if (result.status === 'unavailable') setNote(t('proUnavailable'));
  };

  const restore = async () => {
    setBusy(true); setNote(null);
    const st = await restorePro();
    setBusy(false);
    if (!st) { setNote(available ? t('proPurchaseFailed') : t('proUnavailable')); return; }
    setFromStore(st);
    if (st.isPro) Alert.alert(t('proActiveTitle'), t('proRestoredOk'));
    else setNote(t('proRestoredNone'));
  };

  const open = (url: string | null) => { if (url) Linking.openURL(url).catch(() => {}); };

  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={styles.content}>
      <View style={[styles.hero, { backgroundColor: tone.bg }]}>
        <Typography variant="heading" style={{ color: tone.ink, fontSize: 36, fontWeight: '700' }} accessibilityRole="header">{t('proTitle')}</Typography>
        <Typography style={{ color: tone.ink, textAlign: 'center', marginTop: 4, marginBottom: 14 }}>{t('proSubtitle')}</Typography>
        <View style={styles.heroPets}>
          <PeekingPet pet={HERO_CAT} size={128} />
          <PeekingPet pet={HERO_DOG} size={150} />
        </View>
      </View>

      {reason ? (
        <View style={[styles.reason, { backgroundColor: colors.card }]}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.primary[700]} />
          <Typography style={{ color: colors.text, marginLeft: 8, flex: 1 }}>{t(REASON_TEXT[reason])}</Typography>
        </View>
      ) : null}

      <Card style={[styles.card, !reason && { paddingTop: 38, marginTop: -8 }]}>
        {proFeatures().map((k) => (
          <View key={k} style={styles.feature}>
            <Ionicons name="checkmark-circle" size={20} color={colors.success} />
            <Typography style={{ color: colors.text, marginLeft: 10, flex: 1 }}>{t(k)}</Typography>
          </View>
        ))}
        <View style={styles.feature}>
          <Ionicons name="heart-outline" size={20} color={colors.subtext} />
          <Typography variant="caption" style={{ color: colors.subtext, marginLeft: 10, flex: 1 }}>{t('proFeatFree')}</Typography>
        </View>
        <Typography variant="caption" style={{ color: colors.subtext, marginTop: 6 }}>{t('proKeepPets')}</Typography>
      </Card>

      {isPro ? (
        <Card style={styles.card}>
          <Typography style={{ color: colors.success, fontWeight: '700' }}>{t('proActiveTitle')}</Typography>
          <Typography variant="caption" style={{ color: colors.subtext, marginTop: 4 }}>
            {!expiresAt ? t('proLifetimeActive') : fill(t(willRenew ? 'proRenewsOn' : 'proEndsOn'), { date: formatDueDate(expiresAt, language) })}
          </Typography>
        </Card>
      ) : !available ? (
        <Card style={styles.card}>
          <Typography style={{ color: colors.subtext }}>{t('proUnavailable')}</Typography>
        </Card>
      ) : offers === null ? (
        <View style={styles.center}><ActivityIndicator color={colors.primary[500]} /><Typography variant="caption" style={{ color: colors.subtext, marginTop: 6 }}>{t('proLoadingOffers')}</Typography></View>
      ) : offers.length === 0 ? (
        <Card style={styles.card}>
          <Typography style={{ color: colors.subtext }}>{t('proNoOffers')}</Typography>
          <Button title={t('proRetry')} variant="secondary" onPress={load} style={{ marginTop: 10 }} />
        </Card>
      ) : (
        <View>
          {offers.map((o) => {
            const on = o.id === selected;
            return (
              <Pressable key={o.id} onPress={() => setSelected(o.id)} accessibilityRole="radio" accessibilityState={{ selected: on }}
                style={[styles.offer, { backgroundColor: colors.card, borderColor: on ? colors.primary[500] : colors.border, borderWidth: on ? 2 : 1 }]}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? colors.primary[500] : colors.subtext} />
                <View style={{ marginLeft: 10, flex: 1 }}>
                  <Typography style={{ color: colors.text, fontWeight: '700' }}>{t(PLAN_LABEL[o.period])}</Typography>
                  <Typography variant="caption" style={{ color: colors.subtext }}>{priceLine(o, t)}</Typography>
                  {o.introPrice ? <Typography variant="caption" style={{ color: colors.primary[700] }}>{fill(t('proIntro'), { price: o.introPrice })}</Typography> : null}
                </View>
              </Pressable>
            );
          })}
          <Button title={busy ? t('aiLoading') : t('proBuy')} onPress={buy} disabled={busy || !selected} style={{ marginTop: 6 }} accessibilityLabel={t('proBuy')} />
        </View>
      )}

      {note ? <Typography style={{ color: colors.text, marginTop: 12, textAlign: 'center' }}>{note}</Typography> : null}

      <Pressable onPress={restore} disabled={busy} style={styles.linkBtn} accessibilityRole="button" accessibilityLabel={t('proRestore')}>
        <Typography style={{ color: colors.primary[700], fontWeight: '600' }}>{t('proRestore')}</Typography>
      </Pressable>

      {available && !isPro ? (
        <Typography variant="caption" style={{ color: colors.subtext, marginTop: 6, lineHeight: 18 }}>{t('proAutoRenew')}</Typography>
      ) : null}

      <View style={styles.legal}>
        {links.terms ? (
          <Pressable onPress={() => open(links.terms)} accessibilityRole="link"><Typography variant="caption" style={{ color: colors.primary[700] }}>{t('proTerms')}</Typography></Pressable>
        ) : null}
        {links.privacy ? (
          <Pressable onPress={() => open(links.privacy)} accessibilityRole="link"><Typography variant="caption" style={{ color: colors.primary[700] }}>{t('proPrivacy')}</Typography></Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
};

const HERO_CAT = { type: 'cat' as const, breed: 'tabby' };
const HERO_DOG = { type: 'dog' as const, breed: 'golden' };

const styles = StyleSheet.create({
  content: { padding: 20, paddingBottom: 48 },
  hero: { alignItems: 'center', paddingTop: 28, borderRadius: styling.radius.xl, zIndex: 1 },
  heroPets: { flexDirection: 'row', alignItems: 'flex-end' },
  reason: { flexDirection: 'row', alignItems: 'center', padding: 18, paddingTop: 34, borderRadius: styling.radius.lg, marginTop: -8, marginBottom: 14 },
  card: { padding: 16, marginBottom: 12 },
  feature: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  center: { alignItems: 'center', paddingVertical: 20 },
  offer: { flexDirection: 'row', alignItems: 'center', padding: 14, borderRadius: 14, marginBottom: 10 },
  linkBtn: { alignSelf: 'center', paddingVertical: 12, minHeight: 44, justifyContent: 'center' },
  legal: { flexDirection: 'row', justifyContent: 'center', gap: 20, marginTop: 12 },
});
