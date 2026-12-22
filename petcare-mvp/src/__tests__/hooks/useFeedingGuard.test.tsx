import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent } from '@testing-library/react-native';
import { TodayCard } from '../../components/TodayCard';
import { useFeedingGuard } from '../../hooks/useFeedingGuard';
import { usePetStore } from '../../store/petStore';

const VET = { name: '', clinic: '', phone: '', notes: '' };

function Harness() {
  const guard = useFeedingGuard();
  return <TodayCard pets={usePetStore((s) => s.pets)} onOpenPet={jest.fn()} beforeFoodLog={guard} />;
}

describe('double feeding warning', () => {
  beforeEach(() => {
    usePetStore.setState({ pets: [], supplies: [] });
    usePetStore.getState().addPet({ name: 'Max', type: 'dog', breed: '', gender: 'male', weightKg: 20, foodTargetGrams: 300, waterTargetServings: 4, vet: VET });
  });

  it('asks before a second meal within two hours and logs only on confirm', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const petId = usePetStore.getState().pets[0].id;
    usePetStore.getState().addFoodLog(petId, { date: new Date(Date.now() - 30 * 60000).toISOString(), amountGrams: 100, by: 'Ayşe' });
    const { getByText } = render(<Harness />);
    fireEvent.press(getByText('+100 g'));
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, msg, buttons] = alert.mock.calls[0] as any;
    expect(title).toBe('Fed a moment ago');
    expect(msg).toBe('Max ate 100 g 30 min ago, fed by Ayşe. Log another meal anyway?');
    expect(usePetStore.getState().pets[0].foodLogs).toHaveLength(1);
    buttons[1].onPress();
    expect(usePetStore.getState().pets[0].foodLogs).toHaveLength(2);
    alert.mockRestore();
  });

  it('logs straight away when the last meal was long ago', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const petId = usePetStore.getState().pets[0].id;
    usePetStore.getState().addFoodLog(petId, { date: new Date(Date.now() - 5 * 3600000).toISOString(), amountGrams: 100 });
    const { getByText } = render(<Harness />);
    fireEvent.press(getByText('+100 g'));
    expect(alert).not.toHaveBeenCalled();
    expect(usePetStore.getState().pets[0].foodLogs).toHaveLength(2);
    alert.mockRestore();
  });
});
