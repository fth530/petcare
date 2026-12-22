import React from 'react';
import { render, act } from '@testing-library/react-native';
import { usePetStore } from '../../store/petStore';
import { useHouseholdStore } from '../../store/householdStore';

jest.mock('../../services/CloudSyncService', () => ({
  ...jest.requireActual('../../services/CloudSyncService'),
  isCloudSyncConfigured: () => true,
}));
const mockRun = jest.fn().mockResolvedValue({ remoteFound: true, merged: {} });
jest.mock('../../services/HouseholdSnapshot', () => ({ runHouseholdSync: (push: boolean) => mockRun(push) }));

import { useHouseholdAutoSync, AUTO_PUSH_DEBOUNCE_MS, AUTO_PULL_INTERVAL_MS } from '../../hooks/useHouseholdAutoSync';

function Harness() { useHouseholdAutoSync(); return null; }
const VET = { name: '', clinic: '', phone: '', notes: '' };

describe('useHouseholdAutoSync', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockRun.mockClear();
    usePetStore.setState({ pets: [], supplies: [], hasHydrated: true });
  });
  afterEach(() => { jest.useRealTimers(); useHouseholdStore.getState().leaveHousehold(); });

  it('does nothing outside a household', async () => {
    render(<Harness />);
    await act(async () => { jest.advanceTimersByTime(AUTO_PULL_INTERVAL_MS * 2); });
    expect(mockRun).not.toHaveBeenCalled();
  });

  it('pulls on start, saves a few seconds after a change and pulls again on a timer', async () => {
    act(() => useHouseholdStore.getState().createHousehold('Home', 'Batu', 'ABCDEFGHJK'));
    render(<Harness />);
    await act(async () => {});
    expect(mockRun).toHaveBeenCalledWith(false);
    mockRun.mockClear();
    await act(async () => {
      usePetStore.getState().addPet({ name: 'Max', type: 'dog', breed: '', gender: 'male', weightKg: 20, foodTargetGrams: 300, waterTargetServings: 4, vet: VET });
    });
    await act(async () => { jest.advanceTimersByTime(AUTO_PUSH_DEBOUNCE_MS - 100); });
    expect(mockRun).not.toHaveBeenCalledWith(true);
    await act(async () => { jest.advanceTimersByTime(200); });
    expect(mockRun).toHaveBeenCalledWith(true);
    mockRun.mockClear();
    await act(async () => { jest.advanceTimersByTime(AUTO_PULL_INTERVAL_MS); });
    expect(mockRun).toHaveBeenCalledWith(false);
  });
});
