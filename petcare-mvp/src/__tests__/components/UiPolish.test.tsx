import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { TodayCard } from '../../components/TodayCard';
import { BottomTabBar } from '../../components/BottomTabBar';
import { usePetStore } from '../../store/petStore';
import { relativeDue } from '../../utils/dateUtils';
import { intakeShare } from '../../utils/todayItems';
import { translations } from '../../i18n/translations';
import { translate } from '../../i18n/translate';

jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

const VET = { name: '', clinic: '', phone: '', notes: '' };
const tr = (k: keyof typeof translations.en) => translate('tr', k);

describe('relative due dates', () => {
  it('uses days up to a month, then months, then years', () => {
    expect(relativeDue(0, tr)).toBe('bugün');
    expect(relativeDue(-3, tr)).toMatch(/3/);
    expect(relativeDue(12, tr)).toBe('12 gün sonra');
    expect(relativeDue(42, tr)).toBe('1 ay sonra');
    expect(relativeDue(112, tr)).toBe('4 ay sonra');
    expect(relativeDue(365, tr)).toBe('1 yıl sonra');
    expect(relativeDue(386, tr)).toBe('13 ay sonra');
    expect(relativeDue(800, tr)).toBe('2 yıl sonra');
  });
});

describe('food progress bar', () => {
  it('is full when the target is met, not two thirds full', () => {
    expect(intakeShare(350, 352)).toBeCloseTo(0.994, 2);
    expect(intakeShare(500, 350)).toBe(1);
    expect(intakeShare(0, 350)).toBe(0);
    expect(intakeShare(100, 0)).toBe(0);
  });
});

describe('Today card on the home screen', () => {
  beforeEach(() => {
    usePetStore.setState({ pets: [], supplies: [] });
    for (const name of ['Zeytin', 'Pamuk']) {
      usePetStore.getState().addPet({ name, type: 'dog', breed: '', gender: 'male', weightKg: 20, foodTargetGrams: 300, waterTargetServings: 4, vet: VET });
    }
  });

  it('shows three open rows and lets the rest be opened', () => {
    const { getAllByText, getByText, queryByText } = render(<TodayCard pets={usePetStore.getState().pets} onOpenPet={jest.fn()} maxOpen={3} />);
    expect(getAllByText(/^(Food|Water) ·/)).toHaveLength(3);
    fireEvent.press(getByText('Show 1 more'));
    expect(getAllByText(/^(Food|Water) ·/)).toHaveLength(4);
    fireEvent.press(getByText('Show less'));
    expect(queryByText('Show 1 more')).toBeTruthy();
  });
});

describe('bottom tab bar', () => {
  it('marks the current tab and reports a press on another', () => {
    const onSelect = jest.fn();
    const { getByLabelText } = render(<BottomTabBar active="PetList" onSelect={onSelect} />);
    expect(getByLabelText('Home').props.accessibilityState).toEqual({ selected: true });
    fireEvent.press(getByLabelText('Supplies'));
    expect(onSelect).toHaveBeenCalledWith('Supplies');
  });
});
