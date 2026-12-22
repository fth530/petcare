import React from 'react';
import { act, render } from '@testing-library/react-native';
import { useReminderSync, REMINDER_SYNC_DEBOUNCE_MS } from '../../hooks/useReminderSync';
import { usePetStore } from '../../store/petStore';
import { useSettingsStore } from '../../store/settingsStore';
import * as NotificationService from '../../services/NotificationService';

jest.mock('../../services/NotificationService', () => ({
  scheduleVaccineReminders: jest.fn().mockResolvedValue(undefined),
  scheduleBirthdayReminders: jest.fn().mockResolvedValue(undefined),
  scheduleMedicationReminders: jest.fn().mockResolvedValue(undefined),
}));

function Harness() {
  useReminderSync();
  return null;
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  usePetStore.setState({ pets: [], hasHydrated: true });
  useSettingsStore.setState({
    notifsEnabled: true,
    vaccineEnabled: true,
    birthdayEnabled: false,
    medicationEnabled: true,
  });
});

afterEach(() => jest.useRealTimers());

it('re-plans enabled reminders after data changes, debounced', async () => {
  render(<Harness />);
  await act(async () => {
    jest.advanceTimersByTime(REMINDER_SYNC_DEBOUNCE_MS);
  });
  expect(NotificationService.scheduleVaccineReminders).toHaveBeenCalledTimes(1);
  expect(NotificationService.scheduleMedicationReminders).toHaveBeenCalledTimes(1);
  expect(NotificationService.scheduleBirthdayReminders).not.toHaveBeenCalled();

  act(() => {
    usePetStore.setState({ pets: [] });
    usePetStore.setState({ pets: [] });
  });
  await act(async () => {
    jest.advanceTimersByTime(REMINDER_SYNC_DEBOUNCE_MS);
  });
  expect(NotificationService.scheduleVaccineReminders).toHaveBeenCalledTimes(2);
});

it('does nothing while notifications are off', async () => {
  useSettingsStore.setState({ notifsEnabled: false });
  render(<Harness />);
  await act(async () => {
    jest.advanceTimersByTime(REMINDER_SYNC_DEBOUNCE_MS * 2);
  });
  expect(NotificationService.scheduleVaccineReminders).not.toHaveBeenCalled();
  expect(NotificationService.scheduleMedicationReminders).not.toHaveBeenCalled();
});
