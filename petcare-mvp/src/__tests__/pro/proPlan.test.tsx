import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { canAddPet, proActive, FREE_PET_LIMIT, useProStore } from '../../store/proStore';
import { ProScreen, priceLine } from '../../screens/ProScreen';
import { translations } from '../../i18n/translations';

const t = (k: keyof typeof translations.en) => translations.en[k];

describe('free plan limits', () => {
  it('lets the free plan add one pet and Pro any number', () => {
    expect(FREE_PET_LIMIT).toBe(1);
    expect(canAddPet(0, false)).toBe(true);
    expect(canAddPet(1, false)).toBe(false);
    expect(canAddPet(3, false)).toBe(false); // existing pets stay; only adding is limited
    expect(canAddPet(5, true)).toBe(true);
  });

  it('stops trusting a saved Pro once its period has ended', () => {
    const now = new Date('2026-12-23T12:00:00Z');
    expect(proActive({ isPro: true, expiresAt: '2027-01-01T00:00:00Z' }, now)).toBe(true);
    expect(proActive({ isPro: true, expiresAt: '2026-12-01T00:00:00Z' }, now)).toBe(false);
    expect(proActive({ isPro: true, expiresAt: null }, now)).toBe(true);
    expect(proActive({ isPro: false, expiresAt: null }, now)).toBe(false);
  });
});

describe('price lines', () => {
  it('use the store price string and the period', () => {
    expect(priceLine({ id: 'a', priceString: '₺399,99', period: 'annual', title: '' }, t)).toBe('₺399,99 a year');
    expect(priceLine({ id: 'm', priceString: '$4.99', period: 'monthly', title: '' }, t)).toBe('$4.99 a month');
    expect(priceLine({ id: 'l', priceString: '$59.99', period: 'lifetime', title: '' }, t)).toBe('$59.99 once');
  });
});

describe('Pro screen without store keys', () => {
  beforeEach(() => useProStore.setState({ isPro: false, expiresAt: null, willRenew: false, checkedAt: null }));

  it('explains that purchases are not set up, offers restore and has no buy button', () => {
    const nav = { goBack: jest.fn(), navigate: jest.fn() } as any;
    const { getByText, queryByText, getByLabelText } = render(<ProScreen navigation={nav} route={{ key: 'p', name: 'Pro', params: { reason: 'pets' } } as any} />);
    expect(getByText(translations.en.proLimitPets)).toBeTruthy();
    expect(getByText(translations.en.proUnavailable)).toBeTruthy();
    expect(queryByText('Get Pro')).toBeNull();
    fireEvent.press(getByLabelText('Restore purchases'));
    expect(useProStore.getState().isPro).toBe(false);
  });

  it('names what each paid feature unlocks, including AI, scanning and family', () => {
    const nav = { goBack: jest.fn(), navigate: jest.fn() } as any;
    const { getByText, queryByText } = render(<ProScreen navigation={nav} route={{ key: 'p', name: 'Pro', params: { reason: 'ai' } } as any} />);
    expect(getByText(translations.en.proLimitAi)).toBeTruthy();
    for (const k of ['proFeatPets', 'proFeatAi', 'proFeatPdf', 'proFeatFamily', 'proFeatPhotos', 'proFeatFree'] as const) {
      expect(getByText(translations.en[k])).toBeTruthy();
    }
    // Document reading is off for now, so Pro doesn't promise it.
    expect(queryByText(translations.en.proFeatScan)).toBeNull();
  });

  it('lists document reading again once it is switched back on', () => {
    process.env.EXPO_PUBLIC_DOCUMENT_AI = 'on';
    const nav = { goBack: jest.fn(), navigate: jest.fn() } as any;
    const { getByText } = render(<ProScreen navigation={nav} route={{ key: 'p', name: 'Pro', params: undefined } as any} />);
    expect(getByText(translations.en.proFeatScan)).toBeTruthy();
    delete process.env.EXPO_PUBLIC_DOCUMENT_AI;
  });
});
