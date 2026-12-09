import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { InsuranceScreen } from '../../screens/InsuranceScreen';
import { usePetStore } from '../../store/petStore';

const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() } as any;
const mockRoute = { key: 'Insurance', name: 'Insurance', params: undefined } as any;

beforeEach(() => {
  usePetStore.setState({
    pets: [],
    insurancePolicies: [],
    savedVetClinics: [],
    hasHydrated: true,
    isLoading: false,
  });
});

describe('InsuranceScreen', () => {
  it('renders empty state when there are no policies', () => {
    const { getByText } = render(<InsuranceScreen navigation={mockNav} route={mockRoute} />);
    expect(getByText('Manage your pet insurance policies.')).toBeTruthy();
  });

  it('displays existing insurance policy and monthly total', () => {
    usePetStore.setState({
      insurancePolicies: [
        {
          id: 'pol-1',
          provider: 'Healthy Paws',
          policyNumber: 'HP-999',
          monthlyPremium: 45,
          startDate: '2026-01-01T00:00:00.000Z',
        },
      ],
    });
    const { getByText } = render(<InsuranceScreen navigation={mockNav} route={mockRoute} />);
    expect(getByText('Healthy Paws')).toBeTruthy();
    expect(getByText('$45')).toBeTruthy();
    expect(getByText('$540')).toBeTruthy();
  });

  it('opens add policy modal when add button is pressed', () => {
    const { getByLabelText, getByPlaceholderText } = render(
      <InsuranceScreen navigation={mockNav} route={mockRoute} />
    );
    fireEvent.press(getByLabelText('Add Insurance'));
    expect(getByPlaceholderText('e.g., Healthy Paws')).toBeTruthy();
  });
});
