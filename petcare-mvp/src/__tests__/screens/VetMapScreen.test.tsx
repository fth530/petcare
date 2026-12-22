import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { VetMapScreen } from '../../screens/VetMapScreen';
import { usePetStore } from '../../store/petStore';

const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() } as any;
const mockRoute = { key: 'VetMap', name: 'VetMap', params: undefined } as any;

beforeEach(() => {
  usePetStore.setState({
    pets: [],
    insurancePolicies: [],
    savedVetClinics: [],
    hasHydrated: true,
    isLoading: false,
  });
});

describe('VetMapScreen', () => {
  it('renders map search actions and empty clinics state', () => {
    const { getByText } = render(<VetMapScreen navigation={mockNav} route={mockRoute} />);
    expect(getByText('24/7 Emergency Vet')).toBeTruthy();
    expect(getByText('Find Nearby')).toBeTruthy();
    expect(getByText('SAVED CLINICS (0)')).toBeTruthy();
  });

  it('displays saved vet clinics', () => {
    usePetStore.setState({
      savedVetClinics: [
        {
          id: 'vc-1',
          name: 'City Animal Hospital',
          address: '123 Main St',
          phone: '+1 555 0100',
          isEmergency24h: true,
        },
      ],
    });
    const { getByText } = render(<VetMapScreen navigation={mockNav} route={mockRoute} />);
    expect(getByText('City Animal Hospital')).toBeTruthy();
    expect(getByText('123 Main St')).toBeTruthy();
    expect(getByText('24/7')).toBeTruthy();
  });

  it('opens add clinic modal when add button is pressed', () => {
    const { getByLabelText, getByPlaceholderText } = render(
      <VetMapScreen navigation={mockNav} route={mockRoute} />
    );
    fireEvent.press(getByLabelText('Add Clinic'));
    expect(getByPlaceholderText('e.g., City Animal Hospital')).toBeTruthy();
  });
});
