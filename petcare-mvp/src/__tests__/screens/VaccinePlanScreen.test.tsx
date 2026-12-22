import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { VaccinePlanScreen } from '../../screens/VaccinePlanScreen';
import { usePetStore } from '../../store/petStore';

const VET = { name: '', clinic: '', phone: '', notes: '' };
const nav = { navigate: jest.fn(), setOptions: jest.fn(), goBack: jest.fn() } as any;

beforeEach(() => {
  usePetStore.setState({ pets: [] });
  usePetStore.getState().addPet({ name: 'Pamuk', type: 'cat', breed: '', gender: 'female', weightKg: 1, foodTargetGrams: 100, waterTargetServings: 3, vet: VET,
    dateOfBirth: new Date(Date.now() - 9 * 7 * 86400000).toISOString() });
});

describe('VaccinePlanScreen', () => {
  it('shows the vet disclaimer, builds a kitten plan and marks a dose not needed', () => {
    const petId = usePetStore.getState().pets[0].id;
    const { getByText, getAllByText, getByLabelText } = render(<VaccinePlanScreen navigation={nav} route={{ params: { petId } } as any} />);
    expect(getByText(/Confirm the vaccines and dates with your vet/)).toBeTruthy();
    fireEvent.press(getByText('Create a plan from a template'));
    expect(getByText('Cat: core vaccines')).toBeTruthy();
    fireEvent.press(getByText('Add plan'));
    const events = usePetStore.getState().pets[0].healthEvents;
    expect(events.length).toBeGreaterThanOrEqual(4);
    expect(events.every((e) => e.status === 'planned')).toBe(true);
    expect(getAllByText(/Combination vaccine \(FVRCP\)/).length).toBeGreaterThan(0);
    const first = [...events].sort((a, b) => a.date.localeCompare(b.date))[0];
    fireEvent.press(getByLabelText(`Not needed ${first.title}`));
    expect(usePetStore.getState().pets[0].healthEvents.find((e) => e.id === first.id)!.status).toBe('not_needed');
    expect(getByText('Undo')).toBeTruthy();
  });
});
