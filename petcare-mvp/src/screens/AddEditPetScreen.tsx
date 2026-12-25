import React, { useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable, Alert } from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { AppSwitch } from '../components/AppSwitch';
import { Typography } from '../components/Typography';
import { PetPortrait } from '../components/PetArt';
import { TextInput } from '../components/TextInput';
import { Button } from '../components/Button';
import { Avatar } from '../components/Avatar';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { Pet } from '../types/PetCare';
import { WEIGHT_MAX_KG, NAME_MAX_LENGTH, FOOD_TARGET_GRAMS, WATER_TARGET_SERVINGS } from '../constants';
import { parseDecimal } from '../utils/numbers';
import { suggestedFoodGrams } from '../utils/foodTarget';
import { useIsPro } from '../hooks/useProSync';
import { canAddPet } from '../store/proStore';
import { fill } from '../i18n/translate';
import { PetPhotoSheet } from '../components/PetPhotoSheet';

type Props = NativeStackScreenProps<RootStackParamList, 'AddEditPet'>;

const isValidIsoDate = (v: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  return !isNaN(new Date(v).getTime());
};

export const AddEditPetScreen: React.FC<Props> = ({ route, navigation }) => {
  const { petId } = route.params;
  const isEditing = !!petId;
  const pets = usePetStore((s) => s.pets);
  const addPet = usePetStore((s) => s.addPet);
  const updatePet = usePetStore((s) => s.updatePet);
  const deletePet = usePetStore((s) => s.deletePet);
  const { colors } = useTheme();
  const { t } = useTranslation();

  const existing = isEditing ? pets.find((p) => p.id === petId) : null;

  const [name, setName] = useState(existing?.name ?? '');
  const [type, setType] = useState<Pet['type']>(existing?.type ?? 'dog');
  const [gender, setGender] = useState<Pet['gender']>(existing?.gender ?? 'male');
  const [breed, setBreed] = useState(existing?.breed ?? '');
  const [weightStr, setWeightStr] = useState(existing?.weightKg?.toString() ?? '');
  const [dobStr, setDobStr] = useState(existing?.dateOfBirth ? existing.dateOfBirth.split('T')[0] : '');
  const [avatarUri, setAvatarUri] = useState(existing?.avatarUri ?? '');
  // Empty means "let the app work it out"; a number the owner typed is kept as typed.
  const [foodTarget, setFoodTarget] = useState(existing && !existing.foodTargetAuto ? existing.foodTargetGrams.toString() : '');
  const [waterTarget, setWaterTarget] = useState(existing?.waterTargetServings?.toString() ?? WATER_TARGET_SERVINGS.toString());
  const [vetName, setVetName] = useState(existing?.vet?.name ?? '');
  const [vetClinic, setVetClinic] = useState(existing?.vet?.clinic ?? '');
  const [vetPhone, setVetPhone] = useState(existing?.vet?.phone ?? '');
  const [vetNotes, setVetNotes] = useState(existing?.vet?.notes ?? '');
  const [microchipId, setMicrochipId] = useState(existing?.microchipId ?? '');
  const [isNeutered, setIsNeutered] = useState(Boolean(existing?.isNeutered));
  const [allergies, setAllergies] = useState(existing?.allergies ?? '');
  const [chronicConditions, setChronicConditions] = useState(existing?.chronicConditions ?? '');
  const [emergencyContact, setEmergencyContact] = useState(existing?.emergencyContact ?? '');

  const suggestedFood = useMemo(() => {
    const kg = parseDecimal(weightStr);
    const dob = dobStr && isValidIsoDate(dobStr) ? new Date(dobStr).toISOString() : existing?.dateOfBirth;
    return suggestedFoodGrams({ type, weightKg: isFinite(kg) ? kg : 0, dateOfBirth: dob, isNeutered });
  }, [type, weightStr, dobStr, isNeutered, existing?.dateOfBirth]);

  const isPro = useIsPro();

  const handleSave = () => {
    if (!name.trim()) return;
    // A new pet past the free plan's limit needs Pro; editing an existing pet never does.
    if (!isEditing && !canAddPet(usePetStore.getState().pets.length, isPro)) {
      navigation.navigate('Pro', { reason: 'pets' });
      return;
    }
    if (name.trim().length > NAME_MAX_LENGTH) {
      Alert.alert(t('nameTooLong'), t('nameTooLongMsg'));
      return;
    }
    if (dobStr && !isValidIsoDate(dobStr)) {
      Alert.alert(t('invalidDate'), t('invalidDateMsg'));
      return;
    }
    const parsedWeight = parseDecimal(weightStr);
    if (weightStr && (!isFinite(parsedWeight) || parsedWeight < 0 || parsedWeight > WEIGHT_MAX_KG)) {
      Alert.alert(t('invalidWeight'), t('invalidWeightMsg'));
      return;
    }
    const typedFoodTarget = parseInt(foodTarget, 10);
    const petData = {
      name: name.trim(), type, breed: breed.trim(),
      weightKg: parseDecimal(weightStr) || 0, gender,
      // No birth date stays unknown; it used to become today, which made every such pet a newborn.
      dateOfBirth: dobStr ? new Date(dobStr).toISOString() : existing?.dateOfBirth,
      avatarUri: avatarUri || undefined,
      microchipId: microchipId.trim() || undefined,
      isNeutered,
      allergies: allergies.trim() || undefined,
      chronicConditions: chronicConditions.trim() || undefined,
      emergencyContact: emergencyContact.trim() || undefined,
      ...(typedFoodTarget > 0
        ? { foodTargetGrams: typedFoodTarget, foodTargetAuto: false }
        : { foodTargetGrams: suggestedFood ?? FOOD_TARGET_GRAMS, foodTargetAuto: true }),
      waterTargetServings: parseInt(waterTarget, 10) || WATER_TARGET_SERVINGS,
      vet: { name: vetName.trim(), clinic: vetClinic.trim(), phone: vetPhone.trim(), notes: vetNotes.trim() },
    };
    if (isEditing && petId) updatePet(petId, petData);
    else addPet(petData);
    navigation.goBack();
  };

  React.useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <Pressable
          onPress={handleSave}
          disabled={!name.trim()}
          accessibilityRole="button"
          accessibilityLabel={t('save')}
        >
          <Typography style={{ color: name.trim() ? colors.accent[500] : colors.neutral[300], fontWeight: '600', fontSize: 16, paddingHorizontal: 16, paddingVertical: 10 }}>
            {t('save')}
          </Typography>
        </Pressable>
      ),
    });
  }, [navigation, name, type, gender, breed, weightStr, dobStr, avatarUri, microchipId, isNeutered, allergies, chronicConditions, emergencyContact, foodTarget, waterTarget, vetName, vetClinic, vetPhone, vetNotes, suggestedFood, isPro]);

  const [photoSheetVisible, setPhotoSheetVisible] = useState(false);
  const handlePickImage = () => setPhotoSheetVisible(true);

  const handleDelete = () => {
    Alert.alert(t('deletePet'), t('deletePetConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('delete'), style: 'destructive', onPress: () => { if (petId) deletePet(petId); navigation.popToTop(); } },
    ]);
  };

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.background }]} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {/* Avatar */}
      <View style={styles.avatarSection}>
        <Pressable onPress={handlePickImage} style={styles.avatarPressable} accessibilityLabel={t('tapToChangePhoto')} accessibilityRole="button">
          <Avatar uri={avatarUri} size={148} pet={{ id: petId, type, name, breed }} />
          <View style={[styles.cameraIconContainer, { backgroundColor: colors.accent[500], borderColor: colors.background }]}>
            <Ionicons name="camera" size={20} color="#fff" />
          </View>
        </Pressable>
        <Typography variant="caption" style={{ marginTop: 8, color: colors.subtext }}>{avatarUri ? t('tapToChangePhoto') : t('photoAddHint')}</Typography>
      </View>
      <PetPhotoSheet
        visible={photoSheetVisible}
        petId={petId ?? 'new'}
        hasPhoto={Boolean(avatarUri)}
        onClose={() => setPhotoSheetVisible(false)}
        onChange={(uri) => setAvatarUri(uri ?? '')}
      />

      <View style={styles.form}>
        <TextInput label={`${t('petName')} *`} value={name} onChangeText={setName} placeholder={t('phPetName')} />

        {/* Type */}
        <Typography variant="caption" style={[styles.label, { color: colors.subtext }]}>{t('type')}</Typography>
        <View style={styles.typeSelector}>
          {(['dog', 'cat', 'other'] as const).map((tp) => (
            <Pressable key={tp} onPress={() => setType(tp)}
              style={[styles.typeBtn, { borderColor: type === tp ? colors.action : colors.border, backgroundColor: type === tp ? colors.action : colors.card }]}>
              <PetPortrait pet={{ type: tp, breed: PICKER_BREEDS[tp] }} size={64} />
              <Typography style={{ color: type === tp ? colors.onAction : colors.subtext, textTransform: 'capitalize' }}>
                {t(tp as any)}
              </Typography>
            </Pressable>
          ))}
        </View>

        {/* Gender */}
        <Typography variant="caption" style={[styles.label, { color: colors.subtext }]}>{t('gender')}</Typography>
        <View style={styles.typeSelector}>
          {(['male', 'female'] as const).map((g) => (
            <Pressable key={g} onPress={() => setGender(g)}
              style={[styles.typeBtn, { borderColor: gender === g ? colors.action : colors.border, backgroundColor: gender === g ? colors.action : colors.card }]}>
              <Typography style={{ color: gender === g ? colors.onAction : colors.subtext, textTransform: 'capitalize' }}>
                {t(g as any)}
              </Typography>
            </Pressable>
          ))}
        </View>

        <TextInput label={t('breed')} value={breed} onChangeText={setBreed} placeholder={fill(t('phEg'), { x: 'Golden Retriever' })} />
        <TextInput label={t('weight')} value={weightStr} onChangeText={setWeightStr} placeholder={fill(t('phEg'), { x: '12.5' })} keyboardType="numeric" />
        <TextInput label={t('dateOfBirth')} value={dobStr} onChangeText={setDobStr} placeholder={fill(t('phEg'), { x: '2021-05-10' })} autoCapitalize="none" autoCorrect={false} />

        {/* Nutrition targets */}
        <Typography variant="heading" style={[styles.sectionHeader, { color: colors.text }]}>{t('nutritionTargets')}</Typography>
        <TextInput label={t('foodTarget')} value={foodTarget} onChangeText={setFoodTarget} keyboardType="numeric" placeholder={String(suggestedFood ?? FOOD_TARGET_GRAMS)} />
        <Typography variant="caption" style={{ color: colors.subtext, marginTop: -6, marginBottom: 12 }}>
          {suggestedFood !== null
            ? t('foodTargetAutoHint').replace('{n}', String(suggestedFood))
            : t('foodTargetNoCalc').replace('{n}', String(FOOD_TARGET_GRAMS))}
        </Typography>
        <TextInput label={t('waterTarget')} value={waterTarget} onChangeText={setWaterTarget} keyboardType="numeric" placeholder="4" />

        {/* Medical ID & Safety */}
        <Typography variant="heading" style={[styles.sectionHeader, { color: colors.text }]}>
          {t('medicalIdSafety')}
        </Typography>
        <TextInput label={t('microchipIdLabel')} value={microchipId} onChangeText={setMicrochipId} placeholder={fill(t('phEg'), { x: '985112000123456' })} autoCapitalize="characters" />
        <View style={[styles.switchRow, { borderColor: colors.border, backgroundColor: colors.card }]}>
          <Typography style={{ color: colors.text, fontWeight: '500' }}>{t('neuteredLabel')}</Typography>
          <AppSwitch value={isNeutered} onValueChange={setIsNeutered} />
        </View>
        <TextInput label={t('allergiesLabel')} value={allergies} onChangeText={setAllergies} placeholder={t('phAllergies')} />
        <TextInput label={t('chronicLabel')} value={chronicConditions} onChangeText={setChronicConditions} placeholder={t('phChronic')} />
        <TextInput label={t('secEmergency')} value={emergencyContact} onChangeText={setEmergencyContact} placeholder={t('phEmergency')} />

        {/* Vet info */}
        <Typography variant="heading" style={[styles.sectionHeader, { color: colors.text }]}>{t('vetInfo')}</Typography>
        <TextInput label={t('vetName')} value={vetName} onChangeText={setVetName} placeholder={t('phVetName')} />
        <TextInput label={t('vetClinic')} value={vetClinic} onChangeText={setVetClinic} placeholder={t('phVetClinic')} />
        <TextInput label={t('vetPhone')} value={vetPhone} onChangeText={setVetPhone} placeholder="+1 555 0123" keyboardType="phone-pad" />
        <TextInput label={t('vetNotes')} value={vetNotes} onChangeText={setVetNotes} placeholder={t('phNotes')} multiline numberOfLines={2} />
      </View>

      {isEditing && (
        <Button title={t('deletePet')} variant="danger" onPress={handleDelete} style={styles.deleteBtn} />
      )}
    </ScrollView>
  );
};

/** Fixed coats for the drawings in the type picker. */
const PICKER_BREEDS = { dog: 'golden', cat: 'tabby', other: '' };

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 20 },
  avatarSection: { alignItems: 'center', marginVertical: styling.spacing[24] },
  avatarPressable: { position: 'relative' },
  cameraIconContainer: {
    position: 'absolute', bottom: 0, right: 0,
    width: 36, height: 36, borderRadius: 18,
    alignItems: 'center', justifyContent: 'center', borderWidth: 3,
  },
  form: { marginBottom: styling.spacing[32] },
  label: { marginBottom: 8, fontWeight: '500' },
  sectionHeader: { fontSize: 16, marginTop: styling.spacing[16], marginBottom: styling.spacing[8] },
  typeSelector: { flexDirection: 'row', marginBottom: styling.spacing[16] },
  typeBtn: {
    flex: 1, paddingVertical: 12, borderWidth: 1,
    alignItems: 'center', marginHorizontal: 4, borderRadius: styling.borderRadius,
  },
  deleteBtn: { marginTop: styling.spacing[32] },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderWidth: 1,
    borderRadius: styling.borderRadius,
    marginBottom: styling.spacing[16],
  },
});
