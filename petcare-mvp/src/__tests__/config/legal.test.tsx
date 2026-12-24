import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { privacyPolicyUrl, supportUrl, termsUrl, APPLE_STANDARD_EULA } from '../../config/legal';
import { SettingsScreen } from '../../screens/SettingsScreen';
import { useSettingsStore } from '../../store/settingsStore';

const KEYS = ['EXPO_PUBLIC_PRIVACY_URL', 'EXPO_PUBLIC_PRIVACY_URL_TR', 'EXPO_PUBLIC_SUPPORT_URL', 'EXPO_PUBLIC_TERMS_URL'];
afterEach(() => KEYS.forEach((k) => delete process.env[k]));

describe('legal page addresses', () => {
  it('stay empty until the pages are set, and only take https addresses', () => {
    expect(privacyPolicyUrl('tr')).toBeNull();
    expect(supportUrl()).toBeNull();
    process.env.EXPO_PUBLIC_PRIVACY_URL = 'http://example.com/privacy';
    expect(privacyPolicyUrl('en')).toBeNull();
  });

  it('opens the Turkish policy in Turkish and the English one otherwise', () => {
    process.env.EXPO_PUBLIC_PRIVACY_URL = 'https://example.com/privacy/';
    process.env.EXPO_PUBLIC_PRIVACY_URL_TR = 'https://example.com/gizlilik/';
    expect(privacyPolicyUrl('tr')).toBe('https://example.com/gizlilik/');
    expect(privacyPolicyUrl('de')).toBe('https://example.com/privacy/');
    delete process.env.EXPO_PUBLIC_PRIVACY_URL_TR;
    expect(privacyPolicyUrl('tr')).toBe('https://example.com/privacy/');
  });

  it("falls back to Apple's standard terms on iOS only", () => {
    expect(termsUrl('ios')).toBe(APPLE_STANDARD_EULA);
    expect(termsUrl('android')).toBeNull();
  });
});

describe('Settings about rows', () => {
  const nav = { navigate: jest.fn(), goBack: jest.fn() } as any;
  const route = { key: 's', name: 'Settings', params: undefined } as any;

  it('hides the policy and support rows while no page is live', () => {
    const { queryByText } = render(<SettingsScreen navigation={nav} route={route} />);
    expect(queryByText('Privacy Policy')).toBeNull();
    expect(queryByText('Help & contact')).toBeNull();
  });

  it('opens the policy and support pages once they are set', () => {
    useSettingsStore.setState({ language: 'en' } as any);
    process.env.EXPO_PUBLIC_PRIVACY_URL = 'https://example.com/privacy/';
    process.env.EXPO_PUBLIC_SUPPORT_URL = 'https://example.com/support/';
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as any);
    const { getByText } = render(<SettingsScreen navigation={nav} route={route} />);
    fireEvent.press(getByText('Privacy Policy'));
    fireEvent.press(getByText('Help & contact'));
    expect(open).toHaveBeenCalledWith('https://example.com/privacy/');
    expect(open).toHaveBeenCalledWith('https://example.com/support/');
  });
});
