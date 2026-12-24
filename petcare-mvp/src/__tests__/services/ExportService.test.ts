import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
import {
  exportPetsAsJSON,
  importPetsFromJSON,
  buildHealthSummaryText,
  shareHealthSummary,
} from '../../services/ExportService';
import { Pet } from '../../types/PetCare';

const MOCK_PET: Pet = {
  id: 'p1', name: 'Buddy', type: 'dog', breed: 'Labrador',
  gender: 'male', weightKg: 25, dateOfBirth: '2020-01-01T00:00:00.000Z',
  avatarUri: undefined, foodTargetGrams: 300, waterTargetServings: 4,
  vet: { name: '', clinic: '', phone: '', notes: '' },
  healthEvents: [], foodLogs: [], waterLogs: [], weightLogs: [],
  groomingLogs: [], medications: [], activityLogs: [], expenses: [],
  photos: [], careTasks: [], symptoms: [],
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('ExportService', () => {
  describe('exportPetsAsJSON', () => {
    it('writes pet data to a file', async () => {
      await exportPetsAsJSON([MOCK_PET]);
      expect(FileSystem.writeAsStringAsync).toHaveBeenCalledTimes(1);
      const [filePath, content] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0];
      expect(filePath).toContain('petcare-backup');
      expect(filePath).toContain('.json');
      const parsed = JSON.parse(content);
      expect(parsed.pets).toHaveLength(1);
      expect(parsed.pets[0].name).toBe('Buddy');
    });

    it('shares the exported file', async () => {
      await exportPetsAsJSON([MOCK_PET]);
      expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
    });

    it('handles empty pet array', async () => {
      await exportPetsAsJSON([]);
      expect(FileSystem.writeAsStringAsync).toHaveBeenCalledTimes(1);
      const [, content] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0];
      expect(JSON.parse(content).pets).toHaveLength(0);
    });
  });

  describe('importPetsFromJSON', () => {
    const pick = (json: string) => {
      (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'file:///picked/backup.json' }] });
      (FileSystem.readAsStringAsync as jest.Mock).mockResolvedValueOnce(json);
    };

    it('lets the person pick the file from the phone, and reports a closed picker', async () => {
      (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({ canceled: true, assets: null });
      expect(await importPetsFromJSON()).toBe('cancelled');
    });

    it('reads an older file that only has pets', async () => {
      pick(JSON.stringify({ version: 1, pets: [{ id: 'p1', name: 'Buddy', type: 'dog', gender: 'male', weightKg: 25 }] }));
      const result = await importPetsFromJSON();
      expect(result).not.toBe('cancelled');
      const file = result as Exclude<typeof result, 'cancelled' | null>;
      expect(file.pets).toHaveLength(1);
      expect(file.pets[0].name).toBe('Buddy');
      expect(file.pets[0].healthEvents).toEqual([]);
      expect(file.supplies).toEqual([]);
      expect(FileSystem.readAsStringAsync).toHaveBeenCalledWith('file:///picked/backup.json');
    });

    it('keeps supplies, insurance and clinics from a new file and drops malformed pets', async () => {
      pick(JSON.stringify({
        version: 2,
        pets: [{ id: 'p1', name: 'Valid' }, { bad: true }, null],
        supplies: [{ id: 's1', name: 'Food' }, { name: 'no id' }],
        insurancePolicies: [{ id: 'i1' }],
        savedVetClinics: [{ id: 'c1' }],
      }));
      const file = (await importPetsFromJSON()) as Exclude<Awaited<ReturnType<typeof importPetsFromJSON>>, 'cancelled' | null>;
      expect(file.pets.map((p) => p.name)).toEqual(['Valid']);
      expect(file.supplies.map((x) => x.id)).toEqual(['s1']);
      expect(file.insurancePolicies).toHaveLength(1);
      expect(file.savedVetClinics).toHaveLength(1);
    });

    it('says when a file is not a Petvia backup', async () => {
      pick('{"hello": 1}');
      expect(await importPetsFromJSON()).toBeNull();
    });
  });

  describe('exportPetsAsJSON with everything', () => {
    it('puts supplies, insurance and clinics in the file', async () => {
      await exportPetsAsJSON({ pets: [MOCK_PET], supplies: [{ id: 's1' } as never], insurancePolicies: [], savedVetClinics: [] });
      const [, content] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0];
      const parsed = JSON.parse(content);
      expect(parsed.version).toBe(2);
      expect(parsed.supplies).toEqual([{ id: 's1' }]);
    });
  });

  describe('shareHealthSummary', () => {
    it('builds summary text and sanitizes filename', async () => {
      const petWithSpecialName = { ...MOCK_PET, name: 'Max/Jr*1' };
      const text = buildHealthSummaryText(petWithSpecialName);
      expect(text).toContain('Max/Jr*1');
      await shareHealthSummary(petWithSpecialName);
      const [filePath] = (FileSystem.writeAsStringAsync as jest.Mock).mock.calls[0];
      expect(filePath).toContain('Max_Jr_1-summary.txt');
      expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
    });
  });
});
