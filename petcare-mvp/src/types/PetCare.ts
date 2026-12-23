export interface HealthEvent {
  id: string;
  type: 'vaccine' | 'vet_visit' | 'medication' | 'deworming';
  title: string;
  date: string;
  nextDueDate?: string;
  notes?: string;
  documentUri?: string;
  /** Vaccine plan state. Missing means a recorded event (done). */
  status?: 'planned' | 'done' | 'not_needed';
  /** Template dose this event came from, e.g. 'dog-core-3'. */
  planId?: string;
  /** Repeat after it is done, in months (vaccine plans). */
  repeatMonths?: number;
  /** Vaccine name without the dose label, used to title the next repeat. */
  seriesTitle?: string;
  /** Household member who marked the dose done. */
  doneBy?: string;
}

export interface FoodLog {
  id: string;
  date: string;
  amountGrams: number;
  /** Household member who logged it. */
  by?: string;
}

export interface WaterLog {
  id: string;
  date: string;
  servings: number;
  by?: string;
}

export interface WeightLog {
  id: string;
  date: string;
  weightKg: number;
}

export interface GroomingLog {
  id: string;
  date: string;
  type: 'bath' | 'haircut' | 'nails' | 'ears' | 'teeth' | 'other';
  notes?: string;
}

export interface VetInfo {
  name: string;
  clinic: string;
  phone: string;
  notes: string;
}

export interface MedicationDoseLog {
  id: string;
  date: string;
  by?: string;
}

export interface Medication {
  id: string;
  name: string;
  dosage: string;
  frequency: 'daily' | 'weekly' | 'monthly' | 'as_needed' | 'custom';
  customIntervalDays?: number;
  reminderTimes?: string[];
  startDate: string;
  endDate?: string;
  notes?: string;
  logs: MedicationDoseLog[];
}

export interface ActivityLog {
  id: string;
  date: string;
  type: 'walk' | 'run' | 'play' | 'swim' | 'training' | 'other';
  durationMinutes: number;
  distanceKm?: number;
  notes?: string;
}

export interface Expense {
  id: string;
  date: string;
  category: 'vet' | 'food' | 'medicine' | 'grooming' | 'accessories' | 'other';
  amount: number;
  description: string;
  notes?: string;
}

export interface Photo {
  id: string;
  date: string;
  uri: string;
  caption?: string;
}

export interface CareTask {
  id: string;
  name: string;
  type: 'bath' | 'nails' | 'dental' | 'deworming' | 'flea_treatment' | 'ear_clean' | 'other';
  frequencyDays: number;
  lastDone?: string;
  /** Household member who marked it done last. */
  lastDoneBy?: string;
  notes?: string;
}

export interface Symptom {
  id: string;
  date: string;
  description: string;
  severity: 'mild' | 'moderate' | 'severe';
  photoUri?: string;
  notes?: string;
}

export interface InsurancePolicy {
  id: string;
  petId?: string;
  provider: string;
  policyNumber: string;
  monthlyPremium: number;
  coverageLimit?: number;
  deductible?: number;
  startDate: string;
  renewalDate?: string;
  emergencyPhone?: string;
  notes?: string;
}

export interface SavedVetClinic {
  id: string;
  name: string;
  address: string;
  phone?: string;
  isEmergency24h?: boolean;
  notes?: string;
}

export interface Pet {
  id: string;
  name: string;
  type: 'dog' | 'cat' | 'other';
  breed: string;
  dateOfBirth?: string;
  gender: 'male' | 'female';
  weightKg: number;
  avatarUri?: string;
  microchipId?: string;
  isNeutered?: boolean;
  allergies?: string;
  chronicConditions?: string;
  emergencyContact?: string;
  foodTargetGrams: number;
  /** True when the owner left the food target to the app; it then follows weight and age. */
  foodTargetAuto?: boolean;
  waterTargetServings: number;
  vet: VetInfo;
  healthEvents: HealthEvent[];
  foodLogs: FoodLog[];
  waterLogs: WaterLog[];
  weightLogs: WeightLog[];
  groomingLogs: GroomingLog[];
  medications: Medication[];
  activityLogs: ActivityLog[];
  expenses: Expense[];
  photos: Photo[];
  careTasks: CareTask[];
  symptoms: Symptom[];
}

/** Something the household keeps in stock: food, litter, medicine. */
export interface Supply {
  id: string;
  name: string;
  kind: 'food' | 'litter' | 'medicine' | 'other';
  unit: 'g' | 'pcs';
  /** Amount left, in grams or pieces. */
  quantity: number;
  /** Use per day; when missing it is estimated from linked logs. */
  dailyUse?: number;
  /** Food linked to a pet is reduced by that pet's food logs. */
  petId?: string;
  /** Medicine linked to a medication is reduced by one per logged dose. */
  medicationId?: string;
  /** Warn when this many days or fewer are left. */
  warnDays: number;
  updatedAt: string;
}
