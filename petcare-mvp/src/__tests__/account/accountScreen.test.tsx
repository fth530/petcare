import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';
import { AccountScreen } from '../../screens/AccountScreen';
import { useAccountStore } from '../../store/accountStore';
import { useProStore } from '../../store/proStore';

const nav = { navigate: jest.fn(), goBack: jest.fn(), setOptions: jest.fn() } as any;
const route = { key: 'a', name: 'Account', params: undefined } as any;

beforeEach(() => {
  useAccountStore.setState({ account: null, providers: [], lastBackupAt: null, syncing: false, pendingChoice: null, backupFailed: false });
  useProStore.setState({ isPro: false, expiresAt: null });
  nav.navigate.mockClear();
});

describe('AccountScreen', () => {
  it('shows no sign-in button until sign-in is set up, and says the app works without an account', () => {
    const { getByText, queryByText } = render(<AccountScreen navigation={nav} route={route} />);
    expect(getByText("Signing in isn't available in this version yet.")).toBeTruthy();
    expect(queryByText('Continue with Google')).toBeNull();
    expect(getByText(/Without an account the app works as before/)).toBeTruthy();
  });

  it('offers the sign-in options that are ready', () => {
    useAccountStore.setState({ providers: ['apple', 'google'] });
    // Off iOS the Apple button is drawn by the app (on iOS it's Apple's own button).
    const os = Platform.OS;
    Platform.OS = 'android';
    const { getByText } = render(<AccountScreen navigation={nav} route={route} />);
    Platform.OS = os;
    expect(getByText('Continue with Apple')).toBeTruthy();
    expect(getByText('Continue with Google')).toBeTruthy();
    expect(getByText('Records backup: free for everyone')).toBeTruthy();
  });

  it('when signed in, shows the backup, sends photo backup to Pro and asks before deleting', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    useAccountStore.setState({ account: { userId: 'u', anonymous: false, email: 'batu@example.com', provider: 'google' }, lastBackupAt: '2026-12-24T09:30:00.000Z' });
    const { getByText } = render(<AccountScreen navigation={nav} route={route} />);
    expect(getByText('Signed in as batu@example.com')).toBeTruthy();
    expect(getByText(/Last backup:/)).toBeTruthy();
    fireEvent.press(getByText('Photo backup is part of Pro'));
    expect(nav.navigate).toHaveBeenCalledWith('Pro', { reason: 'photos' });
    fireEvent.press(getByText('Delete account'));
    expect(alert).toHaveBeenCalledWith('Delete account', expect.stringContaining('deleted for good'), expect.any(Array));
    alert.mockRestore();
  });

  it('reminds a Pro subscriber that deleting the account does not cancel the subscription', () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    useProStore.setState({ isPro: true, expiresAt: null });
    useAccountStore.setState({ account: { userId: 'u', anonymous: false, provider: 'apple' } });
    const { getByText } = render(<AccountScreen navigation={nav} route={route} />);
    expect(getByText('Photos are backed up too')).toBeTruthy();
    expect(getByText('Manage subscription')).toBeTruthy();
    expect(getByText(/Sign in with Apple/)).toBeTruthy();
    fireEvent.press(getByText('Delete account'));
    expect(alert.mock.calls[0][1]).toContain("doesn't cancel your Pro subscription");
    alert.mockRestore();
  });

  it('lets the person choose when the phone and the account have different records', () => {
    useAccountStore.setState({
      account: { userId: 'u', anonymous: false },
      pendingChoice: { phonePets: ['Cooper'], accountPets: ['Zeytin', 'Mia'] },
    });
    const { getByText } = render(<AccountScreen navigation={nav} route={route} />);
    expect(getByText('On this phone: Cooper')).toBeTruthy();
    expect(getByText('In your account: Zeytin, Mia')).toBeTruthy();
    expect(getByText('Keep both')).toBeTruthy();
    expect(getByText("Use my account's records")).toBeTruthy();
    expect(getByText("Use this phone's records")).toBeTruthy();
  });
});
