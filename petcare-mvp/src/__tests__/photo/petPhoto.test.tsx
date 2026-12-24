import React from 'react';
import { Platform } from 'react-native';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { pickPetPhoto, forgetPetPhoto } from '../../services/PetPhotoService';
import { PetPhotoSheet } from '../../components/PetPhotoSheet';

const picked = (uri: string) => ({ canceled: false, assets: [{ uri, width: 800, height: 800 }] });

describe('pet photos', () => {
  beforeEach(() => { jest.clearAllMocks(); Platform.OS = 'ios'; });

  it('copies a chosen photo into the app documents so it lasts', async () => {
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce(picked('file:///tmp/cache/ImagePicker/abc.jpg'));
    const res = await pickPetPhoto('library', 'dog1');
    expect(res.status).toBe('picked');
    const target = (FileSystem.copyAsync as jest.Mock).mock.calls[0][0].to as string;
    expect(target.startsWith('file:///mock-document-directory/pet-photos/dog1-')).toBe(true);
    expect(res).toEqual({ status: 'picked', uri: target });
  });

  it('uses the camera when asked and reports a refused permission', async () => {
    (ImagePicker.requestCameraPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
    expect(await pickPetPhoto('camera', 'dog1')).toEqual({ status: 'denied', source: 'camera' });
    expect(ImagePicker.launchCameraAsync).not.toHaveBeenCalled();
    (ImagePicker.launchCameraAsync as jest.Mock).mockResolvedValueOnce(picked('file:///tmp/cam.jpg'));
    expect((await pickPetPhoto('camera', 'dog1')).status).toBe('picked');
  });

  it('treats closing the picker as no change', async () => {
    expect(await pickPetPhoto('library', 'dog1')).toEqual({ status: 'cancelled' });
  });

  it('only deletes photos it copied itself', async () => {
    await forgetPetPhoto('file:///somewhere/else.jpg');
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
    await forgetPetPhoto('file:///mock-document-directory/pet-photos/dog1-1.jpg');
    expect(FileSystem.deleteAsync).toHaveBeenCalledTimes(1);
  });

  it('sheet offers camera, library and remove, and passes the new photo on', async () => {
    (ImagePicker.launchImageLibraryAsync as jest.Mock).mockResolvedValueOnce(picked('file:///tmp/x.jpg'));
    const onChange = jest.fn(); const onClose = jest.fn();
    const { getByLabelText } = render(<PetPhotoSheet visible petId="dog1" hasPhoto onClose={onClose} onChange={onChange} />);
    expect(getByLabelText('Take a photo')).toBeTruthy();
    fireEvent.press(getByLabelText('Choose from library'));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.stringContaining('pet-photos/dog1-')));
    fireEvent.press(getByLabelText('Remove photo'));
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('sheet has no remove option when there is no photo', () => {
    const { queryByLabelText } = render(<PetPhotoSheet visible petId="dog1" hasPhoto={false} onClose={jest.fn()} onChange={jest.fn()} />);
    expect(queryByLabelText('Remove photo')).toBeNull();
  });
});
