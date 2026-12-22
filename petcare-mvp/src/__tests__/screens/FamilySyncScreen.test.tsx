import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { FamilySyncScreen } from '../../screens/FamilySyncScreen';
import { useHouseholdStore } from '../../store/householdStore';
import * as CloudSync from '../../services/CloudSyncService';

const mockNav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() } as unknown as React.ComponentProps<typeof FamilySyncScreen>['navigation'];
const mockRoute = { key: 'FamilySync', name: 'FamilySync', params: undefined } as unknown as React.ComponentProps<typeof FamilySyncScreen>['route'];

beforeEach(() => {
  useHouseholdStore.getState().leaveHousehold();
  jest.restoreAllMocks();
});

describe('FamilySyncScreen', () => {
  it('without the cloud, explains it and offers no household that could not reach anyone', () => {
    jest.spyOn(CloudSync, 'isCloudSyncConfigured').mockReturnValue(false);
    const { queryByPlaceholderText, getByText, queryAllByText } = render(<FamilySyncScreen navigation={mockNav} route={mockRoute} />);
    expect(getByText(/Sharing with family needs the cloud connection/)).toBeTruthy();
    expect(queryByPlaceholderText('e.g., Alex')).toBeNull();
    expect(queryAllByText('Create Household')).toHaveLength(0);
  });

  it('with the cloud, allows creating a household and logging a quick family check-in', () => {
    jest.spyOn(CloudSync, 'isCloudSyncConfigured').mockReturnValue(true);
    const { getByPlaceholderText, getByText, getAllByText } = render(<FamilySyncScreen navigation={mockNav} route={mockRoute} />);

    fireEvent.changeText(getByPlaceholderText('e.g., Alex'), 'Fatih');
    fireEvent.changeText(getByPlaceholderText('e.g., Smith Pet Family'), 'Ev Halki');
    fireEvent.press(getAllByText('Create Household')[1]);

    expect(getByText('Ev Halki')).toBeTruthy();
    expect(getByText('Signed in as Fatih')).toBeTruthy();

    fireEvent.press(getByText('🍖 Fed'));
    expect(useHouseholdStore.getState().activityFeed[0].action).toBe('fed the pets');
  });
});
