import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Typography } from './Typography';
import { styling } from '../theme';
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
    <View style={[styles.wrap, { backgroundColor: colors.background, paddingBottom: Math.max(insets.bottom, 12) }]}>
      <View style={[styles.bar, styling.float, { backgroundColor: colors.card }]} accessibilityRole="tablist">
        {TABS.map((tab) => {
          const on = tab.route === active;
          return (
            <Pressable
              key={tab.route}
              onPress={() => onSelect(tab.route)}
              style={({ pressed }) => [styles.tab, { opacity: pressed ? 0.6 : 1 }]}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              accessibilityLabel={t(tab.label)}
            >
              <View style={[styles.pill, on && { backgroundColor: colors.action }]}>
                <Ionicons
                  name={(on ? tab.iconActive : tab.icon) as React.ComponentProps<typeof Ionicons>['name']}
                  size={21}
                  color={on ? colors.onAction : colors.subtext}
                />
              </View>
              <Typography style={[styles.label, { color: on ? colors.text : colors.subtext, fontWeight: on ? '600' : '400' }]} numberOfLines={1}>
                {t(tab.label)}
              </Typography>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 4 },
  bar: { flexDirection: 'row', borderRadius: styling.radius.xl, paddingVertical: 8, paddingHorizontal: 8 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 52 },
  pill: { width: 56, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontSize: 11, marginTop: 3 },
});
