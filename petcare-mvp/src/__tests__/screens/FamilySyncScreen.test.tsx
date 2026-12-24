import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { FamilySyncScreen } from '../../screens/FamilySyncScreen';
import { useHouseholdStore } from '../../store/householdStore';
import * as CloudSync from '../../services/CloudSyncService';
import { useProStore } from '../../store/proStore';

const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() } as unknown as React.ComponentProps<typeof FamilySyncScreen>['navigation'];
const mockRoute = { key: 'FamilySync', name: 'FamilySync', params: undefined } as unknown as React.ComponentProps<typeof FamilySyncScreen>['route'];

beforeEach(() => {
  useHouseholdStore.getState().leaveHousehold();
  useProStore.setState({ isPro: false, expiresAt: null });
  jest.restoreAllMocks();
  (mockNav.navigate as jest.Mock).mockClear();
});

describe('FamilySyncScreen', () => {
  it('without the cloud, explains it and offers no household that could not reach anyone', () => {
    jest.spyOn(CloudSync, 'isCloudSyncConfigured').mockReturnValue(false);
    const { queryByPlaceholderText, getByText, queryAllByText } = render(<FamilySyncScreen navigation={mockNav} route={mockRoute} />);
    expect(getByText(/Sharing with family needs the cloud connection/)).toBeTruthy();
    expect(queryByPlaceholderText('e.g., Alex')).toBeNull();
    expect(queryAllByText('Create Household')).toHaveLength(0);
  });

  it('on the free plan, starting a household opens Pro and joining stays free', () => {
    jest.spyOn(CloudSync, 'isCloudSyncConfigured').mockReturnValue(true);
    const { getByPlaceholderText, getAllByText, getByText } = render(<FamilySyncScreen navigation={mockNav} route={mockRoute} />);
    fireEvent.changeText(getByPlaceholderText('e.g., Alex'), 'Fatih');
    fireEvent.press(getAllByText('Create Household · PRO')[0]);
    expect(mockNav.navigate).toHaveBeenCalledWith('Pro', { reason: 'family' });
    expect(useHouseholdStore.getState().householdCode).toBeNull();
    expect(getByText('Joining a family home with a code is free.')).toBeTruthy();
  });

  it('with the cloud and Pro, allows creating a household and logging a quick family check-in', () => {
    jest.spyOn(CloudSync, 'isCloudSyncConfigured').mockReturnValue(true);
    useProStore.setState({ isPro: true, expiresAt: null });
    const { getByPlaceholderText, getByText, getAllByText } = render(<FamilySyncScreen navigation={mockNav} route={mockRoute} />);

    fireEvent.changeText(getByPlaceholderText('e.g., Alex'), 'Fatih');
    fireEvent.changeText(getByPlaceholderText('e.g., Our home'), 'Ev Halki');
    fireEvent.press(getAllByText('Create Household')[1]);

    expect(getByText('Ev Halki')).toBeTruthy();
    expect(getByText('Signed in as Fatih')).toBeTruthy();

    fireEvent.press(getByText('🍖 Fed'));
    expect(useHouseholdStore.getState().activityFeed[0].action).toBe('fed the pets');
  });
});
