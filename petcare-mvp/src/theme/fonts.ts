import { Rubik_400Regular } from '@expo-google-fonts/rubik/400Regular';
import { Rubik_500Medium } from '@expo-google-fonts/rubik/500Medium';
import { Rubik_600SemiBold } from '@expo-google-fonts/rubik/600SemiBold';
import { Rubik_700Bold } from '@expo-google-fonts/rubik/700Bold';
import { Rubik_800ExtraBold } from '@expo-google-fonts/rubik/800ExtraBold';
import type { StyleProp, TextStyle } from 'react-native';
import { StyleSheet } from 'react-native';
import type { Language } from '../i18n/translations';

/** Rubik: soft corners, and it covers Latin, Turkish, Polish, Cyrillic and Arabic. */
export const fontAssets = {
  Rubik_400Regular,
  Rubik_500Medium,
  Rubik_600SemiBold,
  Rubik_700Bold,
  Rubik_800ExtraBold,
};

/** Long pet names step down in size and may take a second line instead of being cut off. */
export function nameSize(name: string, largest: number): { fontSize: number; lineHeight: number } {
  const scale = name.length <= 9 ? 1 : name.length <= 13 ? 0.8 : 0.64;
  const fontSize = Math.round(largest * scale);
  return { fontSize, lineHeight: Math.round(fontSize * 1.16) };
}

/** Rubik has no glyphs for these, so they keep the phone's own font and its real weights. */
const SYSTEM_FONT_LANGUAGES: Language[] = ['ja', 'ko', 'zh-CN'];

export function rubikFor(weight: TextStyle['fontWeight']): keyof typeof fontAssets {
  const w = weight === 'bold' ? 700 : Number(weight) || 400;
  if (w >= 800) return 'Rubik_800ExtraBold';
  if (w >= 700) return 'Rubik_700Bold';
  if (w >= 600) return 'Rubik_600SemiBold';
  if (w >= 500) return 'Rubik_500Medium';
  return 'Rubik_400Regular';
}

/**
 * Picks the Rubik file that matches the style's weight. Each weight is its own family, so the
 * weight is dropped from the style; otherwise Android would embolden the font a second time.
 */
export function withAppFont(style: StyleProp<TextStyle>, language: Language): TextStyle {
  const flat = StyleSheet.flatten(style) ?? {};
  if (SYSTEM_FONT_LANGUAGES.includes(language)) return flat;
  return { ...flat, fontFamily: rubikFor(flat.fontWeight), fontWeight: 'normal' };
}
