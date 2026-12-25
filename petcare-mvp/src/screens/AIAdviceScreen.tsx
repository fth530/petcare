import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { View, StyleSheet, ScrollView, ActivityIndicator, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { buildOfflineAdvice, AdvicePriority } from '../utils/offlineAdvice';
import { fill } from '../i18n/translate';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useAiConsent } from '../hooks/useAiConsent';
import { useTranslation } from '../i18n';
import {
  fetchAiUsedThisMonth,
  FREE_AI_PER_MONTH,
  getGeminiPetAdvice,
  GeminiAdviceItem,
} from '../services/GeminiService';
import { useGeminiReady } from '../hooks/useGeminiReady';
import { useAiLimitHandler } from '../hooks/useAiLimitHandler';
import { useIsPro } from '../hooks/useProSync';

type Props = NativeStackScreenProps<RootStackParamList, 'AIAdvice'>;

export const AIAdviceScreen: React.FC<Props> = ({ route }) => {
  const { petId } = route.params;
  const pet = usePetStore((s) => s.pets.find((p) => p.id === petId));
  const { colors } = useTheme();
  const { t, language } = useTranslation();

  const [aiAdvice, setAiAdvice] = useState<GeminiAdviceItem[] | null>(null);
  const [loadingAI, setLoadingAI] = useState(false);

  const localAdvice = useMemo(() => (pet ? buildOfflineAdvice(pet, t) : []), [pet, t]);
  const priorityLabel: Record<AdvicePriority, string> = { high: t('prioHigh'), medium: t('prioMedium'), low: t('prioLow') };
  const advice = aiAdvice ?? localAdvice;
  const geminiReady = useGeminiReady();
  const isPro = useIsPro();
  const onAiLimit = useAiLimitHandler();
  const [aiUsed, setAiUsed] = useState<number | null>(null);

  useEffect(() => {
    if (!geminiReady || isPro) return;
    let alive = true;
    fetchAiUsedThisMonth().then((n) => { if (alive) setAiUsed(n); }).catch(() => {});
    return () => { alive = false; };
  }, [geminiReady, isPro]);

  const { withConsent, modal: consentModal } = useAiConsent();

  const handleAskGemini = useCallback(async () => {
    if (!pet) return;
    if (!geminiReady) return;
    setLoadingAI(true);
    try {
      const items = await getGeminiPetAdvice(pet, language);
      if (items.length > 0) setAiAdvice(items);
      if (!isPro) setAiUsed((n) => (n === null ? null : n + 1));
    } catch (e) {
      if (!onAiLimit(e)) Alert.alert(t('errorTitle'), t('aiUnreachable'));
    } finally {
      setLoadingAI(false);
    }
  }, [pet, geminiReady, language, t, isPro, onAiLimit]);

  if (!pet) return null;

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content}>
      {/* AI Mode Banner */}
      <View style={[styles.banner, { backgroundColor: colors.primary[100], borderColor: colors.primary[500] }]}>
        <Ionicons name="sparkles-outline" size={20} color={colors.primary[500]} />
        <Typography style={{ color: colors.primary[700], marginLeft: 8, flex: 1, fontSize: 13 }}>
          {aiAdvice ? t('adviceLive') : geminiReady ? t('adviceReady') : t('adviceOffline')}
        </Typography>
      </View>

      {/* Without the cloud the button could only say it doesn't work, so it isn't shown. */}
      {geminiReady ? (
        <Button
          title={loadingAI ? t('aiLoading') : aiAdvice ? t('refreshAi') : t('askAi')}
          onPress={() => withConsent(handleAskGemini)}
          disabled={loadingAI}
          style={{ marginBottom: 14 }}
          accessibilityLabel={t('askAi')}
        />
      ) : null}
      {geminiReady && !isPro && aiUsed !== null ? (
        <Typography variant="caption" style={{ color: colors.subtext, textAlign: 'center', marginTop: -6, marginBottom: 14 }}>
          {fill(t('aiFreeLeft'), { n: Math.max(FREE_AI_PER_MONTH - aiUsed, 0), total: FREE_AI_PER_MONTH })}
        </Typography>
      ) : null}

      {loadingAI && (
        <View style={{ alignItems: 'center', paddingVertical: 16 }}>
          <ActivityIndicator size="small" color={colors.primary[500]} />
        </View>
      )}

      <Typography variant="caption" style={[styles.subtitle, { color: colors.subtext }]}>
        {fill(t('recommendationsFor'), { n: advice.length, name: pet.name })}
      </Typography>

      {advice.map((item) => {
        const badgeColor =
          item.priority === 'high'
            ? colors.error
            : item.priority === 'medium'
            ? colors.warning
            : colors.success;
        return (
          <Card key={item.id} style={[styles.adviceCard, { backgroundColor: colors.card }]}>
            <View style={styles.adviceHeader}>
              <View style={[styles.iconCircle, { backgroundColor: colors.primary[100] }]}>
                <Ionicons name={item.icon as React.ComponentProps<typeof Ionicons>['name']} size={22} color={colors.primary[500]} />
              </View>
              <View style={styles.adviceTitleRow}>
                <Typography style={{ fontWeight: '700', color: colors.text, flex: 1 }}>{item.title}</Typography>
                <View style={[styles.priorityBadge, { backgroundColor: `${badgeColor}22` }]}>
                  <Typography style={{ fontSize: 11, fontWeight: '600', color: badgeColor }}>
                    {priorityLabel[item.priority as AdvicePriority] ?? item.priority}
                  </Typography>
                </View>
              </View>
            </View>
            <Typography style={{ color: colors.subtext, lineHeight: 20, marginTop: 8 }}>{item.body}</Typography>
          </Card>
        );
      })}

      <View style={{ height: 32 }} />
      {consentModal}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20 },
  banner: {
    flexDirection: 'row', alignItems: 'center',
    padding: 12, borderRadius: styling.borderRadius,
    borderWidth: 1, marginBottom: 16,
  },
  subtitle: { marginBottom: 12 },
  adviceCard: { marginBottom: 12, padding: 14 },
  adviceHeader: { flexDirection: 'row', alignItems: 'flex-start' },
  iconCircle: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  adviceTitleRow: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  priorityBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, marginLeft: 8 },
});
