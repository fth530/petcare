import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typography } from './Typography';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from '../i18n';
import type { TranslationKey } from '../i18n/translations';

export type TabRoute = 'PetList' | 'FamilyLog' | 'Supplies' | 'Settings';

export const TABS: Array<{ route: TabRoute; label: TranslationKey; icon: string; iconActive: string }> = [
  { route: 'PetList', label: 'tabHome', icon: 'home-outline', iconActive: 'home' },
  { route: 'FamilyLog', label: 'tabLog', icon: 'people-outline', iconActive: 'people' },
  { route: 'Supplies', label: 'tabStock', icon: 'cube-outline', iconActive: 'cube' },
  { route: 'Settings', label: 'settings', icon: 'settings-outline', iconActive: 'settings' },
];

export const BottomTabBar: React.FC<{ active: TabRoute; onSelect: (route: TabRoute) => void }> = ({ active, onSelect }) => {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[styles.bar, { backgroundColor: colors.card, borderTopColor: colors.border, paddingBottom: Math.max(insets.bottom, 8) }]}
      accessibilityRole="tablist"
    >
      {TABS.map((tab) => {
        const on = tab.route === active;
        const color = on ? colors.primary[500] : colors.subtext;
        return (
          <Pressable
            key={tab.route}
            onPress={() => onSelect(tab.route)}
            style={styles.tab}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={t(tab.label)}
          >
            <Ionicons name={(on ? tab.iconActive : tab.icon) as React.ComponentProps<typeof Ionicons>['name']} size={23} color={color} />
            <Typography style={[styles.label, { color, fontWeight: on ? '700' : '500' }]} numberOfLines={1}>{t(tab.label)}</Typography>
          </Pressable>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  label: { fontSize: 11, marginTop: 2 },
});
