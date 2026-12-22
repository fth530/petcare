import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { SuppliesScreen } from '../../screens/SuppliesScreen';
import { TodayCard } from '../../components/TodayCard';
import { usePetStore } from '../../store/petStore';

const nav = { navigate: jest.fn(), setOptions: jest.fn(), goBack: jest.fn() } as any;

beforeEach(() => usePetStore.setState({ pets: [], supplies: [] }));

describe('SuppliesScreen', () => {
  it('adds an item and restocks it', () => {
    const { getByText, getByLabelText, getAllByText } = render(<SuppliesScreen navigation={nav} route={{ params: undefined } as any} />);
    expect(getByText(/No items yet/)).toBeTruthy();
    fireEvent.press(getByText('Add item'));
    fireEvent.changeText(getByLabelText('Item name'), 'Litter 10 L');
    fireEvent.press(getByText('Litter'));
    fireEvent.changeText(getByLabelText('Amount left'), '5000');
    fireEvent.changeText(getByLabelText('Use per day (estimated if empty)'), '1000');
    fireEvent.press(getAllByText('Save')[0]);
    const s = usePetStore.getState().supplies[0];
    expect(s).toMatchObject({ name: 'Litter 10 L', kind: 'litter', unit: 'g', quantity: 5000, dailyUse: 1000, warnDays: 5 });
    expect(getByText('about 5 days left')).toBeTruthy();
    fireEvent.press(getByLabelText('Bought more Litter 10 L'));
    fireEvent.changeText(getByLabelText('Amount added'), '5000');
    fireEvent.press(getAllByText('Save').slice(-1)[0]);
    expect(usePetStore.getState().supplies[0].quantity).toBe(10000);
  });

  it('shows a running-low row on the Today card', () => {
    usePetStore.getState().addSupply({ name: 'Litter', kind: 'litter', unit: 'g', quantity: 2000, dailyUse: 1000, warnDays: 5 });
    const open = jest.fn();
    const { getByText } = render(<TodayCard pets={[]} supplies={usePetStore.getState().supplies} onOpenPet={jest.fn()} onOpenSupplies={open} />);
    expect(getByText('Running low: Litter')).toBeTruthy();
    expect(getByText('about 2 days left')).toBeTruthy();
    fireEvent.press(getByText('View'));
    expect(open).toHaveBeenCalled();
  });
});
