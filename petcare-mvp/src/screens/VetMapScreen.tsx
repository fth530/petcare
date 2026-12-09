import React, { useState, useMemo, useCallback } from 'react';
import {
  View,
  StyleSheet,
  ScrollView,
  Pressable,
  Modal,
  Alert,
  Linking,
  Platform,
  Switch,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { RootStackParamList } from '../navigation/RootNavigator';
import { usePetStore } from '../store/petStore';
import { SavedVetClinic } from '../types/PetCare';
import { Typography } from '../components/Typography';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { TextInput } from '../components/TextInput';
import { styling } from '../theme';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';

type Props = NativeStackScreenProps<RootStackParamList, 'VetMap'>;

function openMapsSearch(query: string) {
  const encoded = encodeURIComponent(query);
  const url =
    Platform.OS === 'ios'
      ? `maps:0,0?q=${encoded}`
      : `https://www.google.com/maps/search/?api=1&query=${encoded}`;
  Linking.openURL(url).catch(() => {
    Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encoded}`).catch(() => {});
  });
}

export const VetMapScreen: React.FC<Props> = () => {
  const pets = usePetStore((s) => s.pets);
  const savedVetClinics = usePetStore((s) => s.savedVetClinics ?? []);
  const addVetClinic = usePetStore((s) => s.addVetClinic);
  const updateVetClinic = usePetStore((s) => s.updateVetClinic);
  const deleteVetClinic = usePetStore((s) => s.deleteVetClinic);
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [modalVisible, setModalVisible] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [isEmergency24h, setIsEmergency24h] = useState(false);
  const [notes, setNotes] = useState('');

  const petVets = useMemo(() => {
    const list: Array<{ key: string; petName: string; vetName: string; clinic: string; phone: string }> = [];
    for (const pet of pets) {
      if (pet.vet?.name || pet.vet?.clinic || pet.vet?.phone) {
        list.push({
          key: `${pet.id}-vet`,
          petName: pet.name,
          vetName: pet.vet.name,
          clinic: pet.vet.clinic,
          phone: pet.vet.phone,
        });
      }
    }
    return list;
  }, [pets]);

  const resetForm = useCallback(() => {
    setEditingId(null);
    setName('');
    setAddress('');
    setPhone('');
    setIsEmergency24h(false);
    setNotes('');
  }, []);

  const openAddModal = useCallback(() => {
    resetForm();
    setModalVisible(true);
  }, [resetForm]);

  const openEditModal = useCallback((clinic: SavedVetClinic) => {
    setEditingId(clinic.id);
    setName(clinic.name);
    setAddress(clinic.address);
    setPhone(clinic.phone ?? '');
    setIsEmergency24h(Boolean(clinic.isEmergency24h));
    setNotes(clinic.notes ?? '');
    setModalVisible(true);
  }, []);

  const handleSave = useCallback(() => {
    const trimmedName = name.trim();
    const trimmedAddress = address.trim();
    if (!trimmedName || !trimmedAddress) {
      Alert.alert(t('errorTitle'), `${t('vetClinic')} & Address required.`);
      return;
    }
    const payload: Omit<SavedVetClinic, 'id'> = {
      name: trimmedName,
      address: trimmedAddress,
      phone: phone.trim() || undefined,
      isEmergency24h,
      notes: notes.trim() || undefined,
    };
    if (editingId) {
      updateVetClinic(editingId, payload);
    } else {
      addVetClinic(payload);
    }
    setModalVisible(false);
    resetForm();
  }, [name, address, phone, isEmergency24h, notes, editingId, addVetClinic, updateVetClinic, resetForm, t]);

  const handleDelete = useCallback(
    (clinic: SavedVetClinic) => {
      Alert.alert(t('delete'), `${clinic.name}?`, [
        { text: t('cancel'), style: 'cancel' },
        { text: t('delete'), style: 'destructive', onPress: () => deleteVetClinic(clinic.id) },
      ]);
    },
    [deleteVetClinic, t]
  );

  const handleCall = useCallback((tel: string) => {
    Linking.openURL(`tel:${tel}`).catch(() => {});
  }, []);

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Quick Map Search */}
      <Card style={styles.sectionCard}>
        <View style={styles.headerRow}>
          <View style={[styles.iconBadge, { backgroundColor: colors.primary[100] }]}>
            <Ionicons name="map-outline" size={24} color={colors.primary[500]} />
          </View>
          <View style={{ flex: 1 }}>
            <Typography variant="heading" style={[styles.sectionTitle, { color: colors.text }]}>
              {t('vetMap')}
            </Typography>
            <Typography variant="caption" style={{ color: colors.subtext }}>
              {t('vetMapDesc')}
            </Typography>
          </View>
        </View>
        <View style={styles.mapActions}>
          <Button
            title={t('vetMap')}
            onPress={() => openMapsSearch('veterinary clinic near me')}
            style={styles.mapBtn}
            accessibilityLabel="Search nearby veterinary clinics on map"
          />
          <View style={{ width: 10 }} />
          <Button
            title="24/7 Emergency"
            variant="danger"
            onPress={() => openMapsSearch('24 hour emergency veterinary clinic near me')}
            style={styles.mapBtn}
            accessibilityLabel="Search 24 hour emergency veterinary clinics"
          />
        </View>
      </Card>

      {/* Saved Pets' Veterinarians */}
      {petVets.length > 0 && (
        <>
          <Typography variant="caption" style={[styles.groupLabel, { color: colors.subtext }]}>
            {t('vetInfo').toUpperCase()}
          </Typography>
          {petVets.map((item) => (
            <Card key={item.key} style={styles.clinicCard}>
              <View style={styles.clinicHeader}>
                <View style={{ flex: 1 }}>
                  <Typography style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>
                    {item.clinic || item.vetName}
                  </Typography>
                  {item.vetName && item.clinic ? (
                    <Typography variant="caption" style={{ color: colors.subtext }}>
                      {item.vetName}
                    </Typography>
                  ) : null}
                  <Typography variant="caption" style={{ color: colors.primary[500], marginTop: 2 }}>
                    🐾 {item.petName}
                  </Typography>
                </View>
                <View style={styles.actionIcons}>
                  {item.phone ? (
                    <Pressable
                      onPress={() => handleCall(item.phone)}
                      style={[styles.circleBtn, { backgroundColor: `${colors.success}22` }]}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('callVet')} ${item.clinic || item.vetName}`}
                    >
                      <Ionicons name="call-outline" size={18} color={colors.success} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => openMapsSearch(item.clinic || item.vetName)}
                    style={[styles.circleBtn, { backgroundColor: colors.primary[100] }]}
                    accessibilityRole="button"
                    accessibilityLabel={`Open ${item.clinic || item.vetName} in maps`}
                  >
                    <Ionicons name="navigate-outline" size={18} color={colors.primary[500]} />
                  </Pressable>
                </View>
              </View>
            </Card>
          ))}
        </>
      )}

      {/* Custom Saved Clinics */}
      <View style={styles.groupHeader}>
        <Typography variant="caption" style={[styles.groupLabel, { color: colors.subtext, marginBottom: 0 }]}>
          {t('vetClinic').toUpperCase()} ({savedVetClinics.length})
        </Typography>
        <Pressable
          onPress={openAddModal}
          style={styles.addLink}
          accessibilityRole="button"
          accessibilityLabel={`${t('add')} ${t('vetClinic')}`}
        >
          <Ionicons name="add-circle-outline" size={20} color={colors.accent[500]} />
          <Typography style={{ color: colors.accent[500], fontWeight: '600', marginLeft: 4 }}>
            {t('add')}
          </Typography>
        </Pressable>
      </View>

      {savedVetClinics.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="location-outline" size={40} color={colors.neutral[300]} />
          <Typography variant="caption" style={{ color: colors.subtext, marginTop: 8, textAlign: 'center' }}>
            {t('vetMapDesc')}
          </Typography>
          <Button
            title={`+ ${t('add')} ${t('vetClinic')}`}
            variant="secondary"
            onPress={openAddModal}
            style={{ marginTop: 14 }}
          />
        </Card>
      ) : (
        savedVetClinics.map((clinic) => (
          <Card key={clinic.id} style={styles.clinicCard}>
            <View style={styles.clinicHeader}>
              <View style={{ flex: 1 }}>
                <View style={styles.titleBadgeRow}>
                  <Typography style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>
                    {clinic.name}
                  </Typography>
                  {clinic.isEmergency24h && (
                    <View style={[styles.emergencyBadge, { backgroundColor: `${colors.error}22` }]}>
                      <Typography style={{ color: colors.error, fontSize: 10, fontWeight: '700' }}>
                        24/7
                      </Typography>
                    </View>
                  )}
                </View>
                <Typography variant="caption" style={{ color: colors.subtext, marginTop: 2 }}>
                  {clinic.address}
                </Typography>
                {clinic.phone ? (
                  <Typography variant="caption" style={{ color: colors.primary[500], marginTop: 2 }}>
                    {clinic.phone}
                  </Typography>
                ) : null}
                {clinic.notes ? (
                  <Typography variant="caption" style={{ color: colors.subtext, fontStyle: 'italic', marginTop: 4 }}>
                    {clinic.notes}
                  </Typography>
                ) : null}
              </View>
              <View style={styles.actionIcons}>
                {clinic.phone ? (
                  <Pressable
                    onPress={() => handleCall(clinic.phone!)}
                    style={[styles.circleBtn, { backgroundColor: `${colors.success}22` }]}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('callVet')} ${clinic.name}`}
                  >
                    <Ionicons name="call-outline" size={18} color={colors.success} />
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => openMapsSearch(`${clinic.name} ${clinic.address}`)}
                  style={[styles.circleBtn, { backgroundColor: colors.primary[100] }]}
                  accessibilityRole="button"
                  accessibilityLabel={`Directions to ${clinic.name}`}
                >
                  <Ionicons name="navigate-outline" size={18} color={colors.primary[500]} />
                </Pressable>
                <Pressable
                  onPress={() => openEditModal(clinic)}
                  style={[styles.circleBtn, { backgroundColor: colors.neutral[100] }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('edit')} ${clinic.name}`}
                >
                  <Ionicons name="create-outline" size={18} color={colors.subtext} />
                </Pressable>
                <Pressable
                  onPress={() => handleDelete(clinic)}
                  style={[styles.circleBtn, { backgroundColor: `${colors.error}18` }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${t('delete')} ${clinic.name}`}
                >
                  <Ionicons name="trash-outline" size={18} color={colors.error} />
                </Pressable>
              </View>
            </View>
          </Card>
        ))
      )}

      {/* Add / Edit Clinic Modal */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.overlay}>
          <ScrollView style={[styles.modal, { backgroundColor: colors.card }]} keyboardShouldPersistTaps="handled">
            <Typography variant="heading" style={{ color: colors.text, marginBottom: 16 }}>
              {editingId ? t('edit') : t('add')} {t('vetClinic')}
            </Typography>
            <TextInput
              label={`${t('vetClinic')} *`}
              value={name}
              onChangeText={setName}
              placeholder="e.g., City Animal Hospital"
            />
            <TextInput
              label="Address *"
              value={address}
              onChangeText={setAddress}
              placeholder="e.g., 123 Main St"
            />
            <TextInput
              label={t('vetPhone')}
              value={phone}
              onChangeText={setPhone}
              placeholder="+1 555 0199"
              keyboardType="phone-pad"
            />
            <View style={styles.switchRow}>
              <Typography style={{ color: colors.text, fontWeight: '500' }}>24/7 Emergency</Typography>
              <Switch
                value={isEmergency24h}
                onValueChange={setIsEmergency24h}
                trackColor={{ true: colors.error }}
              />
            </View>
            <TextInput
              label={t('notes')}
              value={notes}
              onChangeText={setNotes}
              placeholder="Parking, doctor name..."
              multiline
              numberOfLines={2}
            />
            <View style={styles.modalActions}>
              <Button
                title={t('cancel')}
                variant="secondary"
                style={styles.actionBtn}
                onPress={() => setModalVisible(false)}
              />
              <View style={{ width: 12 }} />
              <Button title={t('save')} style={styles.actionBtn} onPress={handleSave} />
            </View>
          </ScrollView>
        </View>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, paddingBottom: 32 },
  sectionCard: { marginBottom: 20 },
  headerRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 14, gap: 12 },
  iconBadge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  mapActions: { flexDirection: 'row' },
  mapBtn: { flex: 1, paddingVertical: 12 },
  groupHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  groupLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1, marginBottom: 8, marginLeft: 4 },
  addLink: { flexDirection: 'row', alignItems: 'center', padding: 4 },
  clinicCard: { marginBottom: 12 },
  clinicHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  titleBadgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  emergencyBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8 },
  actionIcons: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  circleBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  emptyCard: { alignItems: 'center', paddingVertical: 28 },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 20 },
  modal: { maxHeight: '88%', padding: 20, borderRadius: styling.borderRadius },
  switchRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  modalActions: { flexDirection: 'row', marginTop: 8, paddingBottom: 20 },
  actionBtn: { flex: 1 },
});
