import React, { useState } from 'react';
import { View, StyleSheet, ScrollView, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Avatar } from '../components/Avatar';
import { TextInput } from '../components/TextInput';
import { Button } from '../components/Button';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { exportLostPetPosterAsPDF } from '../services/PDFService';

type Props = NativeStackScreenProps<RootStackParamList, 'LostPetPoster'>;

const todayStr = () => new Date().toISOString().split('T')[0];

export const LostPetPosterScreen: React.FC<Props> = ({ route }) => {
  const { petId } = route.params;
  const pet = usePetStore((s) => s.pets.find((p) => p.id === petId));
  const { colors } = useTheme();
  const { t, language } = useTranslation();

  const [lastSeenLocation, setLastSeenLocation] = useState('');
  const [lastSeenDate, setLastSeenDate] = useState(todayStr());
  const [contactPhone, setContactPhone] = useState(pet?.emergencyContact || pet?.vet?.phone || '');
  const [reward, setReward] = useState('');
  const [distinguishingMarks, setDistinguishingMarks] = useState('');
  const [generating, setGenerating] = useState(false);

  if (!pet) return null;

  const handleGenerate = async () => {
    if (!lastSeenLocation.trim() || !contactPhone.trim()) {
      Alert.alert(t('errorTitle'), 'Please enter Last Seen Location and Contact Phone.');
      return;
    }
    setGenerating(true);
    try {
      await exportLostPetPosterAsPDF(pet, {
        lastSeenLocation: lastSeenLocation.trim(),
        lastSeenDate: lastSeenDate.trim() || todayStr(),
        contactPhone: contactPhone.trim(),
        reward: reward.trim() || undefined,
        distinguishingMarks: distinguishingMarks.trim() || undefined,
      }, language);
    } catch {
      Alert.alert(t('errorTitle'), t('pdfExportError'));
    } finally {
      setGenerating(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Live Poster Preview */}
      <Card style={[styles.previewCard, { borderColor: colors.error, borderWidth: 2 }]}>
        <View style={[styles.banner, { backgroundColor: colors.error }]}>
          <Ionicons name="megaphone-outline" size={20} color="#FFFFFF" />
          <Typography style={styles.bannerTitle}>LOST {pet.type.toUpperCase()}</Typography>
        </View>
        <View style={styles.previewBody}>
          <Avatar uri={pet.avatarUri} size={84} />
          <Typography variant="heading" style={{ fontSize: 22, color: colors.text, marginTop: 8 }}>
            {pet.name}
          </Typography>
          <Typography variant="caption" style={{ color: colors.subtext }}>
            {pet.breed} · {pet.weightKg} kg
            {pet.microchipId ? ` · Chip: ${pet.microchipId}` : ''}
          </Typography>
          {reward.trim() ? (
            <View style={[styles.rewardPill, { backgroundColor: `${colors.warning}22`, borderColor: colors.warning }]}>
              <Typography style={{ color: colors.warning, fontWeight: '700', fontSize: 13 }}>
                REWARD: {reward.trim()}
              </Typography>
            </View>
          ) : null}
          {contactPhone.trim() ? (
            <Typography style={{ color: colors.error, fontWeight: '800', fontSize: 16, marginTop: 8 }}>
              📞 {contactPhone.trim()}
            </Typography>
          ) : null}
        </View>
      </Card>

      {/* Form */}
      <Card>
        <TextInput
          label={`${t('lastSeenLocation')} *`}
          value={lastSeenLocation}
          onChangeText={setLastSeenLocation}
          placeholder="e.g., Central Park near Oak St"
        />
        <TextInput
          label={t('lastSeenDate')}
          value={lastSeenDate}
          onChangeText={setLastSeenDate}
          placeholder="2026-12-09"
          autoCapitalize="none"
        />
        <TextInput
          label={`${t('contactPhone')} *`}
          value={contactPhone}
          onChangeText={setContactPhone}
          placeholder="+90 555 123 4567"
          keyboardType="phone-pad"
        />
        <TextInput
          label={t('rewardOptional')}
          value={reward}
          onChangeText={setReward}
          placeholder="e.g., $200 / 5000 TL"
        />
        <TextInput
          label={t('distinguishingMarks')}
          value={distinguishingMarks}
          onChangeText={setDistinguishingMarks}
          placeholder="e.g., Red collar, white spot on left paw"
          multiline
          numberOfLines={2}
        />

        <Button
          title={generating ? t('generatingPdf') : t('generatePosterBtn')}
          variant="danger"
          onPress={handleGenerate}
          accessibilityLabel={t('generatePosterBtn')}
        />
      </Card>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 36 },
  previewCard: { padding: 0, overflow: 'hidden', marginBottom: 16 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    gap: 8,
  },
  bannerTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '900', letterSpacing: 2 },
  previewBody: { alignItems: 'center', padding: 16 },
  rewardPill: {
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: styling.borderRadius,
    borderWidth: 1,
  },
});
