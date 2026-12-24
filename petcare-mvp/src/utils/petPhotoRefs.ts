import { Pet } from '../types/PetCare';

/** Applies `fn` to every picture a pet record points at: profile photo, album, vet documents, symptom photos. */
export function mapPetPictures(pet: Pet, fn: (uri: string) => string): Pet {
  const map = (uri: string | undefined) => (uri ? fn(uri) : uri);
  return {
    ...pet,
    avatarUri: map(pet.avatarUri),
    photos: (pet.photos ?? []).map((ph) => ({ ...ph, uri: fn(ph.uri) })),
    healthEvents: (pet.healthEvents ?? []).map((e) => (e.documentUri ? { ...e, documentUri: map(e.documentUri) } : e)),
    symptoms: (pet.symptoms ?? []).map((sy) => (sy.photoUri ? { ...sy, photoUri: map(sy.photoUri) } : sy)),
  };
}

/** Every picture uri a list of pets points at. */
export function petPictureUris(pets: Pet[]): string[] {
  const out: string[] = [];
  for (const pet of pets) mapPetPictures(pet, (uri) => { out.push(uri); return uri; });
  return out;
}

/** Prefix for a kept photo inside a backup: the same on every phone, unlike a file path. */
export const PORTABLE_PHOTO_PREFIX = 'petvia-photo:';
