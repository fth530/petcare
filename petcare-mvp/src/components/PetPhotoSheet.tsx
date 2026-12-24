import React, { useState } from 'react';
import { Modal, Pressable, StyleSheet, Alert, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Typography } from './Typography';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import { styling } from '../theme';
import { pickPetPhoto, PhotoSource } from '../services/PetPhotoService';

interface Props {
  visible: boolean;
  petId: string;
  hasPhoto: boolean;
  onClose: () => void;
  /** A new photo's address, or undefined when the photo was removed. */
  onChange: (uri: string | undefined) => void;
}

/** A small sheet to take, choose or remove a pet's photo. */
export const PetPhotoSheet: React.FC<Props> = ({ visible, petId, hasPhoto, onClose, onChange }) => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);

  const choose = async (source: PhotoSource) => {
    setBusy(true);
    const res = await pickPetPhoto(source, petId);
    setBusy(false);
    if (res.status === 'picked') { onChange(res.uri); onClose(); return; }
    if (res.status === 'cancelled') return;
    onClose();
    if (res.status === 'denied') Alert.alert(t('permissionNeeded'), t(res.source === 'camera' ? 'cameraPermissionMsg' : 'photoPermissionMsg'));
    else Alert.alert(t('errorTitle'), t('photoSaveFailed'));
  };

  const rows: { key: string; icon: keyof typeof Ionicons.glyphMap; label: string; danger?: boolean; onPress: () => void }[] = [
    { key: 'camera', icon: 'camera-outline', label: t('photoTake'), onPress: () => choose('camera') },
    { key: 'library', icon: 'images-outline', label: t('photoChoose'), onPress: () => choose('library') },
  ];
  if (hasPhoto) rows.push({ key: 'remove', icon: 'trash-outline', label: t('photoRemove'), danger: true, onPress: () => { onChange(undefined); onClose(); } });

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel={t('cancel')}>
        <Pressable style={[styles.sheet, { backgroundColor: colors.card }]} onPress={() => {}}>
          <Typography variant="heading" style={{ color: colors.text, fontSize: 17, marginBottom: 8 }}>{t('photoSheetTitle')}</Typography>
          {busy ? (
            <ActivityIndicator style={{ marginVertical: 24 }} color={colors.primary[500]} />
          ) : (
            rows.map((r) => (
              <Pressable
                key={r.key}
                onPress={r.onPress}
                style={[styles.row, { borderBottomColor: colors.border }]}
                accessibilityRole="button"
                accessibilityLabel={r.label}
              >
                <Ionicons name={r.icon} size={22} color={r.danger ? colors.error : colors.primary[500]} />
                <Typography style={{ marginLeft: 12, color: r.danger ? colors.error : colors.text, fontSize: 16 }}>{r.label}</Typography>
              </Pressable>
            ))
          )}
          <Pressable onPress={onClose} style={styles.cancel} accessibilityRole="button">
            <Typography style={{ color: colors.subtext, fontWeight: '600' }}>{t('cancel')}</Typography>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  sheet: { padding: 20, paddingBottom: 32, borderTopLeftRadius: styling.radius.lg, borderTopRightRadius: styling.radius.lg },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth },
  cancel: { alignItems: 'center', paddingTop: 16 },
});
