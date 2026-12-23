import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import { usePetStore } from '../../store/petStore';
import { AddEditPetScreen } from '../../screens/AddEditPetScreen';

jest.mock('expo-image-picker', () => ({ requestMediaLibraryPermissionsAsync: jest.fn(), launchImageLibraryAsync: jest.fn() }));

const makeNav = () => {
  let save: (() => void) | null = null;
  const navigation = {
    goBack: jest.fn(),
    navigate: jest.fn(),
    setOptions: jest.fn((opts: { headerRight?: () => React.ReactElement }) => {
      if (opts.headerRight) save = () => (opts.headerRight!() as React.ReactElement<{ onPress: () => void }>).props.onPress();
    }),
  };
  return { navigation, save: () => save?.() };
};

beforeEach(() => usePetStore.setState({ pets: [], hasHydrated: true }));

describe('food target on the pet form', () => {
  it('suggests a cat amount from weight, leaves it to the app when empty, and keeps no birth date unknown', () => {
    const nav = makeNav();
    const { getByPlaceholderText, getByText } = render(
      <AddEditPetScreen navigation={nav.navigation as any} route={{ key: 'k', name: 'AddEditPet', params: {} } as any} />
    );
    fireEvent.changeText(getByPlaceholderText('e.g., Max'), 'Pamuk');
    fireEvent.press(getByText('Cat'));
    fireEvent.changeText(getByPlaceholderText('e.g., 12.5'), '4');
    expect(getByText(/Leave empty to use 80 g a day/)).toBeTruthy();
    act(() => nav.save());
    const [p] = usePetStore.getState().pets;
    expect(p).toMatchObject({ type: 'cat', foodTargetAuto: true, foodTargetGrams: 80 });
    expect(p.dateOfBirth).toBeUndefined();
  });

  it('keeps a target the owner typed', () => {
    const nav = makeNav();
    const { getByPlaceholderText, getByText, getAllByPlaceholderText } = render(
      <AddEditPetScreen navigation={nav.navigation as any} route={{ key: 'k', name: 'AddEditPet', params: {} } as any} />
    );
    fireEvent.changeText(getByPlaceholderText('e.g., Max'), 'Zeytin');
    fireEvent.changeText(getByPlaceholderText('e.g., 12.5'), '24');
    expect(getByText(/Leave empty to use 390 g a day/)).toBeTruthy();
    fireEvent.changeText(getAllByPlaceholderText('390')[0], '320');
    act(() => nav.save());
    expect(usePetStore.getState().pets[0]).toMatchObject({ foodTargetAuto: false, foodTargetGrams: 320 });
  });
});
