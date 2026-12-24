import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Pet } from '../types/PetCare';
import { format, parseISO } from 'date-fns';

export async function exportPetsAsJSON(pets: Pet[]): Promise<void> {
  const json = JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), pets }, null, 2);
  const uri = FileSystem.documentDirectory + 'petcare-backup.json';
  await FileSystem.writeAsStringAsync(uri, json, { encoding: FileSystem.EncodingType.UTF8 });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/json', dialogTitle: 'Petvia' });
  }
}

function normalizeImportedPet(raw: unknown): Pet | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string' || !obj.name.trim()) return null;
  const validType = obj.type === 'dog' || obj.type === 'cat' || obj.type === 'other' ? obj.type : 'other';
  const validGender = obj.gender === 'male' || obj.gender === 'female' ? obj.gender : 'male';
  const rawVet = (obj.vet && typeof obj.vet === 'object' ? obj.vet : {}) as Record<string, unknown>;

  return {
    id: obj.id,
    name: obj.name.trim(),
    type: validType,
    breed: typeof obj.breed === 'string' ? obj.breed : '',
    dateOfBirth: typeof obj.dateOfBirth === 'string' ? obj.dateOfBirth : undefined,
    gender: validGender,
    weightKg: typeof obj.weightKg === 'number' && isFinite(obj.weightKg) ? obj.weightKg : 0,
    avatarUri: typeof obj.avatarUri === 'string' ? obj.avatarUri : undefined,
    foodTargetGrams: typeof obj.foodTargetGrams === 'number' && obj.foodTargetGrams > 0 ? obj.foodTargetGrams : 300,
    // Kept on restore: these were dropped before, so a backup lost the medical ID fields.
    foodTargetAuto: typeof obj.foodTargetAuto === 'boolean' ? obj.foodTargetAuto : undefined,
    isNeutered: typeof obj.isNeutered === 'boolean' ? obj.isNeutered : undefined,
    microchipId: typeof obj.microchipId === 'string' ? obj.microchipId : undefined,
    allergies: typeof obj.allergies === 'string' ? obj.allergies : undefined,
    chronicConditions: typeof obj.chronicConditions === 'string' ? obj.chronicConditions : undefined,
    emergencyContact: typeof obj.emergencyContact === 'string' ? obj.emergencyContact : undefined,
    waterTargetServings: typeof obj.waterTargetServings === 'number' && obj.waterTargetServings > 0 ? obj.waterTargetServings : 4,
    vet: {
      name: typeof rawVet.name === 'string' ? rawVet.name : '',
      clinic: typeof rawVet.clinic === 'string' ? rawVet.clinic : '',
      phone: typeof rawVet.phone === 'string' ? rawVet.phone : '',
      notes: typeof rawVet.notes === 'string' ? rawVet.notes : '',
    },
    healthEvents: Array.isArray(obj.healthEvents) ? obj.healthEvents : [],
    foodLogs: Array.isArray(obj.foodLogs) ? obj.foodLogs : [],
    waterLogs: Array.isArray(obj.waterLogs) ? obj.waterLogs : [],
    weightLogs: Array.isArray(obj.weightLogs) ? obj.weightLogs : [],
    groomingLogs: Array.isArray(obj.groomingLogs) ? obj.groomingLogs : [],
    medications: Array.isArray(obj.medications) ? obj.medications : [],
    activityLogs: Array.isArray(obj.activityLogs) ? obj.activityLogs : [],
    expenses: Array.isArray(obj.expenses) ? obj.expenses : [],
    photos: Array.isArray(obj.photos) ? obj.photos : [],
    careTasks: Array.isArray(obj.careTasks) ? obj.careTasks : [],
    symptoms: Array.isArray(obj.symptoms) ? obj.symptoms : [],
  };
}

export async function importPetsFromJSON(): Promise<Pet[] | null> {
  try {
    const uri = FileSystem.documentDirectory + 'petcare-backup.json';
    const exists = await FileSystem.getInfoAsync(uri);
    if (!exists.exists) return null;
    const json = await FileSystem.readAsStringAsync(uri);
    const data = JSON.parse(json) as { pets?: unknown };
    if (!Array.isArray(data.pets)) return null;
    const validated = data.pets
      .map(normalizeImportedPet)
      .filter((p): p is Pet => p !== null);
    return validated;
  } catch {
    return null;
  }
}

export function buildHealthSummaryText(pet: Pet): string {
  const events = [...pet.healthEvents]
    .sort((a, b) => parseISO(b.date).getTime() - parseISO(a.date).getTime())
    .slice(0, 10)
    .map((e) => `• ${e.title} (${format(parseISO(e.date), 'dd MMM yyyy')})`)
    .join('\n');

  return [
    `🐾 ${pet.name} — Health Summary`,
    `Breed: ${pet.breed} | Weight: ${pet.weightKg} kg`,
    `Vet: ${pet.vet?.name || 'N/A'} — ${pet.vet?.phone || ''}`,
    '',
    'Recent Health Events:',
    events || 'None',
    '',
    `Petvia — ${format(new Date(), 'dd MMM yyyy')}`,
  ].join('\n');
}

export async function shareHealthSummary(pet: Pet): Promise<void> {
  const text = buildHealthSummaryText(pet);
  const safeName = pet.name.replace(/[^a-zA-Z0-9_-]/g, '_') || 'pet';
  const uri = FileSystem.documentDirectory + `${safeName}-summary.txt`;
  await FileSystem.writeAsStringAsync(uri, text);
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'text/plain' });
  }
}
