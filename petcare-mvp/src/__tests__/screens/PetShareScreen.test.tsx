import React from 'react';
import { Alert } from 'react-native';
import { render, fireEvent, act } from '@testing-library/react-native';
import { PetShareScreen } from '../../screens/PetShareScreen';
import { usePetStore } from '../../store/petStore';
import { useShareStore } from '../../store/shareStore';
import * as Service from '../../services/PetShareService';

const VET = { name: '', clinic: '', phone: '', notes: '' };
const nav = { navigate: jest.fn(), setOptions: jest.fn(), goBack: jest.fn() } as any;

beforeEach(() => {
  usePetStore.setState({ pets: [] });
  useShareStore.setState({ shares: [] });
  usePetStore.getState().addPet({ name: 'Max', type: 'dog', breed: '', gender: 'male', weightKg: 20, foodTargetGrams: 300, waterTargetServings: 4, vet: VET });
});
afterEach(() => jest.restoreAllMocks());

const route = () => ({ params: { petId: usePetStore.getState().pets[0].id } }) as any;

describe('PetShareScreen', () => {
  it('explains the setup and keeps the button off without cloud settings', () => {
    const { getByText } = render(<PetShareScreen navigation={nav} route={route()} />);
    expect(getByText(/Share cards need the cloud connection/)).toBeTruthy();
    expect(getByText('Vet contact')).toBeTruthy();
  });

  it('creates a card with the chosen sections, shows the QR and closes access', async () => {
    jest.spyOn(Service, 'isPetShareConfigured').mockReturnValue(true);
    jest.spyOn(Service, 'shareLink').mockImplementation((tok) => `https://cards.example/#${tok}`);
    const create = jest.spyOn(Service, 'createPetShare').mockResolvedValue({ ok: true, token: 'T'.repeat(43), expiresAt: new Date(Date.now() + 3600000).toISOString() });
    const revoke = jest.spyOn(Service, 'revokePetShare').mockResolvedValue(true);
    const alert = jest.spyOn(Alert, 'alert');
    const { getByText, getAllByText, getByLabelText, queryByLabelText } = render(<PetShareScreen navigation={nav} route={route()} />);
    fireEvent(getByLabelText('Allergies and conditions'), 'valueChange', false);
    fireEvent.press(getByText('1 hour'));
    await act(async () => { fireEvent.press(getByText('Create card')); });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ pet: expect.objectContaining({ name: 'Max' }) }), 1);
    expect(useShareStore.getState().shares[0].sections).toEqual(['basics', 'vaccines', 'medications']);
    expect(getByLabelText("Scan to open Max's card")).toBeTruthy();
    fireEvent.press(getAllByText('Close access')[0]);
    const buttons = alert.mock.calls[0][2] as any[];
    await act(async () => { await buttons[1].onPress(); });
    expect(revoke).toHaveBeenCalledWith('T'.repeat(43));
    expect(useShareStore.getState().shares[0].revokedAt).toBeTruthy();
    expect(queryByLabelText("Scan to open Max's card")).toBeNull();
  });
});
