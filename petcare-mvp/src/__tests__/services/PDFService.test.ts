import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import {
  exportPetPassportAsPDF,
  exportVetVisitReportAsPDF,
  exportLostPetPosterAsPDF,
} from '../../services/PDFService';
import { Pet } from '../../types/PetCare';

const BASE_PET: Pet = {
  id: 'p1',
  name: 'Max <script>alert(1)</script>',
  type: 'dog',
  breed: 'Golden & Lab',
  gender: 'male',
  weightKg: 30,
  dateOfBirth: '2021-05-10T00:00:00.000Z',
  foodTargetGrams: 300,
  waterTargetServings: 4,
  vet: { name: 'Dr. "Smith"', clinic: 'City <Vet>', phone: '+1 555', notes: '' },
  healthEvents: [
    {
      id: 'e1',
      type: 'vaccine',
      title: 'Rabies <b>Shot</b>',
      date: '2025-05-10T00:00:00.000Z',
    },
  ],
  foodLogs: [],
  waterLogs: [],
  weightLogs: [],
  groomingLogs: [],
  medications: [
    {
      id: 'm1',
      name: 'Med <img src=x>',
      dosage: '1 pill',
      frequency: 'daily',
      startDate: '2025-01-01T00:00:00.000Z',
      logs: [],
    },
  ],
  activityLogs: [],
  expenses: [],
  photos: [],
  careTasks: [],
  symptoms: [],
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('PDFService', () => {
  it('escapes HTML special characters before printing PDF', async () => {
    await exportPetPassportAsPDF(BASE_PET);

    expect(Print.printToFileAsync).toHaveBeenCalledTimes(1);
    const { html } = (Print.printToFileAsync as jest.Mock).mock.calls[0][0];
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('Golden &amp; Lab');
    expect(html).toContain('Dr. &quot;Smith&quot;');
    expect(html).toContain('Rabies &lt;b&gt;Shot&lt;/b&gt;');
    expect(html).toContain('Med &lt;img src=x&gt;');
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
  });

  it('generates Vet Visit Report PDF with escaped medical alerts and symptoms', async () => {
    const petWithSymptoms: Pet = {
      ...BASE_PET,
      microchipId: 'MC-12345',
      allergies: 'Chicken & <Peanuts>',
      symptoms: [
        {
          id: 's1',
          date: new Date().toISOString(),
          description: 'Limping <b>left leg</b>',
          severity: 'severe',
        },
      ],
    };

    await exportVetVisitReportAsPDF(petWithSymptoms);
    expect(Print.printToFileAsync).toHaveBeenCalledTimes(1);
    const { html } = (Print.printToFileAsync as jest.Mock).mock.calls[0][0];
    expect(html).toContain('Vet Visit Report');
    expect(html).toContain('MC-12345');
    expect(html).toContain('Chicken &amp; &lt;Peanuts&gt;');
    expect(html).toContain('Limping &lt;b&gt;left leg&lt;/b&gt;');
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
  });

  it('generates Lost Pet Emergency Poster PDF with escaped fields', async () => {
    await exportLostPetPosterAsPDF(BASE_PET, {
      lastSeenLocation: 'Central <Park>',
      lastSeenDate: '2026-12-09',
      contactPhone: '+90 555 000 1122',
      reward: '$500',
    });
    expect(Print.printToFileAsync).toHaveBeenCalledTimes(1);
    const { html } = (Print.printToFileAsync as jest.Mock).mock.calls[0][0];
    expect(html).toContain('LOST DOG');
    expect(html).toContain('Central &lt;Park&gt;');
    expect(html).toContain('$500');
    expect(html).toContain('+90 555 000 1122');
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
  });
});
