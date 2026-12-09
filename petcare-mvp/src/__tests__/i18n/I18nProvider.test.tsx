jest.unmock('../../i18n');

import React from 'react';
import { Text, Pressable, View } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { I18nProvider, useTranslation, Language } from '../../i18n';
import { translations } from '../../i18n/translations';

jest.mock('expo-localization', () => ({
  getLocales: () => [{ languageCode: 'en' }],
}));

const ALL_LANGS = Object.keys(translations) as Language[];

const LanguageSwitcherProbe = () => {
  const { language, isRTL, t, setLanguage } = useTranslation();
  return (
    <View>
      <Text testID="current-lang">{language}</Text>
      <Text testID="is-rtl">{String(isRTL)}</Text>
      <Text testID="title-myPets">{t('myPets')}</Text>
      <Text testID="title-familySync">{t('familySync')}</Text>
      <Text testID="title-toxicGuide">{t('toxicGuide')}</Text>
      {ALL_LANGS.map((lang) => (
        <Pressable key={lang} testID={`btn-${lang}`} onPress={() => setLanguage(lang)}>
          <Text>{lang}</Text>
        </Pressable>
      ))}
    </View>
  );
};

beforeEach(() => {
  jest.clearAllMocks();
  (AsyncStorage.getItem as jest.Mock).mockResolvedValue(null);
});

describe('I18nProvider live language switching', () => {
  it('switches cleanly across all 14 languages, persists to AsyncStorage, and sets RTL for Arabic', async () => {
    const { getByTestId } = render(
      <I18nProvider>
        <LanguageSwitcherProbe />
      </I18nProvider>
    );

    for (const lang of ALL_LANGS) {
      fireEvent.press(getByTestId(`btn-${lang}`));
      await waitFor(() => {
        expect(getByTestId('current-lang').props.children).toBe(lang);
        expect(getByTestId('is-rtl').props.children).toBe(String(lang === 'ar'));
        expect(getByTestId('title-myPets').props.children).toBe(translations[lang].myPets);
        expect(getByTestId('title-familySync').props.children).toBe(translations[lang].familySync);
        expect(getByTestId('title-toxicGuide').props.children).toBe(translations[lang].toxicGuide);
      });
      expect(AsyncStorage.setItem).toHaveBeenCalledWith('petcare-language', lang);
    }
  });

  it('restores previously saved language from AsyncStorage on mount', async () => {
    (AsyncStorage.getItem as jest.Mock).mockResolvedValueOnce('ko');
    const { getByTestId } = render(
      <I18nProvider>
        <LanguageSwitcherProbe />
      </I18nProvider>
    );

    await waitFor(() => {
      expect(getByTestId('current-lang').props.children).toBe('ko');
      expect(getByTestId('title-myPets').props.children).toBe(translations.ko.myPets);
    });
  });
});
