import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';

export type PhotoSource = 'camera' | 'library';

/** What came of asking for a photo. */
export type PhotoPick =
  | { status: 'picked'; uri: string }
  | { status: 'cancelled' }
  | { status: 'denied'; source: PhotoSource }
  | { status: 'failed' };

export const PHOTO_DIR = 'pet-photos/';
/** Web photos are kept as small JPEGs inside the app's own storage, so this keeps them light. */
const WEB_SIZE = 512;

/** Lets the person take or choose a square photo and keeps a copy the app owns. */
export async function pickPetPhoto(source: PhotoSource, petId: string): Promise<PhotoPick> {
  try {
    const permission = source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return { status: 'denied', source };

    const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7 };
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    const asset = !result.canceled ? result.assets?.[0] : undefined;
    if (!asset?.uri) return { status: 'cancelled' };

    const uri = await keepPhoto(asset.uri, petId);
    return uri ? { status: 'picked', uri } : { status: 'failed' };
  } catch {
    return { status: 'failed' };
  }
}

/**
 * The picker hands back a temporary file (or, on the web, a link that dies on reload), so the
 * photo would vanish later. On phones it is copied into the app's documents; on the web it is
 * cropped, shrunk and stored as a data URI.
 */
async function keepPhoto(uri: string, petId: string): Promise<string | null> {
  if (Platform.OS === 'web') return toSmallDataUri(uri);
  if (!FileSystem.documentDirectory) return uri;
  const dir = FileSystem.documentDirectory + PHOTO_DIR;
  await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
  const ext = /\.(png|jpe?g|heic|webp)$/i.exec(uri)?.[1]?.toLowerCase() ?? 'jpg';
  const target = `${dir}${petId.replace(/[^\w-]/g, '')}-${Date.now()}.${ext}`;
  await FileSystem.copyAsync({ from: uri, to: target });
  return target;
}

/**
 * Keeps a picked picture (album photo, vet document, symptom photo) as a file the app owns, so it
 * doesn't vanish when the picker's temporary file is cleaned up. Returns the original uri if the
 * copy fails, and on the web.
 */
export async function keepPhotoFile(uri: string, petId: string): Promise<string> {
  if (Platform.OS === 'web' || !FileSystem.documentDirectory) return uri;
  try {
    const dir = FileSystem.documentDirectory + PHOTO_DIR;
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true }).catch(() => {});
    const ext = /\.(png|jpe?g|heic|webp)$/i.exec(uri)?.[1]?.toLowerCase() ?? 'jpg';
    const target = `${dir}${petId.replace(/[^\w-]/g, '')}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
    await FileSystem.copyAsync({ from: uri, to: target });
    return target;
  } catch {
    return uri;
  }
}

/** The file name of a photo kept in the app's photo folder, or null for any other uri. */
export function photoFileName(uri: string | undefined): string | null {
  if (!uri || !uri.startsWith('file:')) return null;
  const m = /\/pet-photos\/([\w.-]+)$/.exec(uri);
  return m ? m[1] : null;
}

/** Where a kept photo lives on this phone now. */
export function localPhotoUri(name: string): string {
  return `${FileSystem.documentDirectory ?? ''}${PHOTO_DIR}${name}`;
}

/**
 * iOS can move the app's folder after an update or a restore, which breaks a saved full path.
 * Kept photos are pointed back at the current folder; any other uri is left as it is.
 */
export function relinkPhotoUri(uri: string | undefined): string | undefined {
  const name = photoFileName(uri);
  if (!name || !FileSystem.documentDirectory) return uri;
  const current = localPhotoUri(name);
  return current === uri ? uri : current;
}

/** Removes a photo the app copied earlier; anything else is left alone. */
export async function forgetPetPhoto(uri?: string): Promise<void> {
  if (!uri || Platform.OS === 'web' || !FileSystem.documentDirectory) return;
  const name = photoFileName(uri);
  if (!name) return;
  await FileSystem.deleteAsync(localPhotoUri(name), { idempotent: true }).catch(() => {});
}

function toSmallDataUri(src: string): Promise<string | null> {
  return new Promise((resolve) => {
    const g = globalThis as unknown as { Image?: new () => HTMLImageElement; document?: Document };
    if (!g.Image || !g.document) { resolve(null); return; }
    const img = new g.Image();
    img.onload = () => {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      if (!side) { resolve(null); return; }
      const canvas = g.document!.createElement('canvas');
      canvas.width = canvas.height = Math.min(WEB_SIZE, side);
      const ctx = canvas.getContext('2d');
      if (!ctx) { resolve(null); return; }
      // Centre crop to a square, like the phone's crop step.
      ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
