import { useTheme } from '../context/ThemeContext';
import { usePetStore } from '../store/petStore';
import { petTones, PetTone } from '../theme';

/** The pastel tone at a position in the list; it repeats after the last one. */
export function useTones(): PetTone[] {
  const { isDark } = useTheme();
  return isDark ? petTones.dark : petTones.light;
}

/** A pet's own tone, by the order it was added, so it looks the same on every screen. */
export function usePetTone(petId?: string): PetTone {
  const tones = useTones();
  const index = usePetStore((s) => s.pets.findIndex((p) => p.id === petId));
  return tones[Math.max(index, 0) % tones.length];
}
