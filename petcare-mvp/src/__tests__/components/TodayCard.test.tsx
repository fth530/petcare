import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { TodayCard } from '../../components/TodayCard';
import { usePetStore } from '../../store/petStore';

const VET = { name: '', clinic: '', phone: '', notes: '' };

beforeEach(() => {
  usePetStore.setState({ pets: [], hasHydrated: true, isLoading: false });
  usePetStore.getState().addPet({ name: 'Max', type: 'dog', breed: 'Lab', gender: 'male', weightKg: 20, foodTargetGrams: 300, waterTargetServings: 4, vet: VET });
});

const petId = () => usePetStore.getState().pets[0].id;
const pet = () => usePetStore.getState().pets[0];

describe('TodayCard', () => {
  it('logs water, food and a due medication with one tap each', () => {
    usePetStore.getState().addMedication(petId(), { name: 'Pill', dosage: '1 tab', frequency: 'daily', startDate: new Date(Date.now() - 86400000).toISOString() });
    const { getByText, getByLabelText } = render(<TodayCard pets={usePetStore.getState().pets} onOpenPet={jest.fn()} />);
    expect(getByText('3 left')).toBeTruthy();
    fireEvent.press(getByText('+1'));
    expect(pet().waterLogs).toHaveLength(1);
    fireEvent.press(getByText('+150 g'));
    expect(pet().foodLogs[0].amountGrams).toBe(150);
    fireEvent.press(getByLabelText(/^Given Max Pill/));
    expect(pet().medications[0].logs).toHaveLength(1);
  });

  it('lets a caller hold a food log and run it later', () => {
    let held: (() => void) | null = null;
    const before = jest.fn((_p, _g, proceed) => { held = proceed; return false; });
    const { getByText } = render(<TodayCard pets={usePetStore.getState().pets} onOpenPet={jest.fn()} beforeFoodLog={before} />);
    fireEvent.press(getByText('+150 g'));
    expect(pet().foodLogs).toHaveLength(0);
    held!();
    expect(pet().foodLogs).toHaveLength(1);
  });
});
