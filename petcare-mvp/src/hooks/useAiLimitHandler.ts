import { useCallback } from 'react';
import { Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/RootNavigator';
import { useTranslation } from '../i18n';
import { isAiLimitError } from '../services/GeminiService';

/**
 * Turns the server's plan answers into the right next step: the Pro screen when Pro would help,
 * a short note when the limit is a daily or fair-use one. Returns false for any other error.
 */
export function useAiLimitHandler(): (error: unknown) => boolean {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { t } = useTranslation();
  return useCallback((error: unknown) => {
    if (!isAiLimitError(error)) return false;
    if (error.kind === 'pro_required') {
      navigation.navigate('Pro', { reason: 'scan' });
    } else if (error.reason === 'busy') {
      Alert.alert(t('aiLimitTitle'), t('aiBusy'));
    } else if (error.reason === 'day') {
      Alert.alert(t('aiLimitTitle'), t('aiDayDone'));
    } else if (error.pro) {
      Alert.alert(t('aiLimitTitle'), t('aiProMonthDone'));
    } else {
      navigation.navigate('Pro', { reason: 'ai' });
    }
    return true;
  }, [navigation, t]);
}
