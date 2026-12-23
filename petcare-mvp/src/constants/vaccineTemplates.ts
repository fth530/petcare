import { addDays, addMonths, addWeeks, isValid, parseISO, startOfDay } from 'date-fns';
import { HealthEvent, Pet } from '../types/PetCare';
import { translations, TranslationKey } from '../i18n/translations';

/**
 * Starter vaccine plans. They follow the core / non-core split and timing in:
 * - WSAVA Vaccination Guidelines Group, "2024 Guidelines for the Vaccination of Dogs and Cats"
 *   (puppy and kitten core doses every 2–4 weeks with the last at 16 weeks or later,
 *   revaccination at or after 26 weeks, then no more often than needed — typically every 3 years;
 *   rabies core where endemic; leptospirosis and FeLV core only where the risk exists).
 * - 2022 AAHA Canine Vaccination Guidelines (one-year booster after the puppy series, 3-year core
 *   interval in adults, leptospirosis strongly considered and boosted yearly).
 * - 2020 AAHA/AAFP Feline Vaccination Guidelines (FVRCP series to 16 weeks, booster at 6 months,
 *   FeLV for all kittens with a booster 12 months later).
 * Rabies boosters depend on the product label and local rules, so the plan uses 12 months and the
 * owner can change it. Every date is editable; the app tells owners to confirm the plan with their vet.
 */
export interface VaccineSeries {
  id: string;
  nameKey: TranslationKey;
  /** Age in weeks for each dose of the first series. */
  doseAgesWeeks: number[];
  /** Booster after the series: months after the last series dose. */
  boosterAfterMonths?: number;
  /** Repeat interval once the booster (or last dose) is done. */
  repeatMonths: number;
  optional?: boolean;
}

export interface VaccineTemplate {
  id: 'dog-core' | 'cat-core';
  species: 'dog' | 'cat';
  nameKey: TranslationKey;
  series: VaccineSeries[];
}

export const VACCINE_TEMPLATES: VaccineTemplate[] = [
  {
    id: 'dog-core', species: 'dog', nameKey: 'templateDogCore',
    series: [
      // 26 weeks ≈ 6 months after birth; the WSAVA 26-week dose replaces waiting until 12–16 months.
      { id: 'dhpp', nameKey: 'vxDhpp', doseAgesWeeks: [8, 12, 16, 26], repeatMonths: 36 },
      { id: 'rabies', nameKey: 'vxRabies', doseAgesWeeks: [16], boosterAfterMonths: 12, repeatMonths: 12 },
      { id: 'lepto', nameKey: 'vxLepto', doseAgesWeeks: [12, 16], repeatMonths: 12, optional: true },
      { id: 'kennel', nameKey: 'vxKennel', doseAgesWeeks: [16], repeatMonths: 12, optional: true },
    ],
  },
  {
    id: 'cat-core', species: 'cat', nameKey: 'templateCatCore',
    series: [
      { id: 'fvrcp', nameKey: 'vxFvrcp', doseAgesWeeks: [8, 12, 16, 26], repeatMonths: 36 },
      { id: 'rabies', nameKey: 'vxRabies', doseAgesWeeks: [16], boosterAfterMonths: 12, repeatMonths: 12 },
      { id: 'felv', nameKey: 'vxFelv', doseAgesWeeks: [8, 12], boosterAfterMonths: 12, repeatMonths: 12, optional: true },
    ],
  },
];

export function templateForPet(pet: Pet): VaccineTemplate | null {
  return VACCINE_TEMPLATES.find((tpl) => tpl.species === pet.type) ?? null;
}

export interface PlannedDose {
  planId: string;
  seriesId: string;
  nameKey: TranslationKey;
  /** 1-based dose number within the first series; 0 for a booster or catch-up. */
  doseNumber: number;
  kind: 'dose' | 'booster' | 'catchup';
  date: string;
  /** Set on the last planned dose of a series: when it is done, the next one is planned this far out. */
  repeatMonths?: number;
  optional: boolean;
}

/** Every way a series' name is written in the app's languages, plus its short code, in lower case. */
function seriesAliases(nameKey: TranslationKey): string[] {
  const out = new Set<string>();
  for (const lang of Object.values(translations)) {
    const name = String((lang as Record<string, string>)[nameKey] ?? '').toLowerCase();
    if (!name) continue;
    out.add(name.split(' (')[0].trim());
    const code = name.match(/\(([^)]+)\)/);
    if (code) out.add(code[1].trim());
  }
  return [...out].filter((a) => a.length >= 3);
}

/**
 * True when the pet already has this vaccine on record and it is still covered: given within the
 * repeat interval, or with a next due date still ahead. Then an adult doesn't get a catch-up dose.
 */
export function seriesCovered(events: HealthEvent[], series: VaccineSeries, now: Date = new Date()): boolean {
  const aliases = seriesAliases(series.nameKey);
  return events.some((e) => {
    if (e.type !== 'vaccine' || e.status === 'not_needed') return false;
    const title = `${e.seriesTitle ?? ''} ${e.title}`.toLowerCase();
    if (!aliases.some((a) => title.includes(a))) return false;
    if (e.status === 'planned') return true;
    const due = e.nextDueDate ? parseISO(e.nextDueDate) : null;
    if (due && isValid(due) && due >= startOfDay(now)) return true;
    const given = parseISO(e.date);
    return isValid(given) && addMonths(given, series.repeatMonths) >= startOfDay(now);
  });
}

/** Days from today used for a catch-up dose when the series dates have all passed. */
export const CATCH_UP_DAYS = 7;

/** Shortest gap kept between a catch-up dose and the next dose of the same series. */
export const MIN_DOSE_GAP_DAYS = 14;

/** Whether any vaccine of this series is on record (given or planned), however old. */
export function seriesOnRecord(events: HealthEvent[], series: VaccineSeries): boolean {
  const aliases = seriesAliases(series.nameKey);
  return events.some((e) => {
    if (e.type !== 'vaccine' || e.status === 'not_needed') return false;
    const title = `${e.seriesTitle ?? ''} ${e.title}`.toLowerCase();
    return aliases.some((a) => title.includes(a));
  });
}

/**
 * Builds the doses still ahead for a pet. Doses dated before today are left out. When a whole
 * series is in the past (an adult, or no birth date) a single catch-up dose a week from now stands
 * in for it, so the owner can mark it done, change the date or mark it not needed. A series the
 * pet already has on record and still covered gets no catch-up.
 */
export function buildVaccinePlan(pet: Pet, template: VaccineTemplate, opts: { includeOptional: boolean }, now: Date = new Date()): PlannedDose[] {
  const today = startOfDay(now);
  const dob = pet.dateOfBirth ? parseISO(pet.dateOfBirth) : null;
  const hasDob = Boolean(dob && isValid(dob));
  const doses: PlannedDose[] = [];

  for (const series of template.series) {
    if (series.optional && !opts.includeOptional) continue;
    const seriesDoses: PlannedDose[] = [];
    if (hasDob) {
      series.doseAgesWeeks.forEach((weeks, i) => {
        seriesDoses.push({
          planId: `${template.id}-${series.id}-${i + 1}`, seriesId: series.id, nameKey: series.nameKey,
          doseNumber: i + 1, kind: 'dose', date: addWeeks(startOfDay(dob!), weeks).toISOString(),
          optional: Boolean(series.optional),
        });
      });
      if (series.boosterAfterMonths) {
        const lastWeeks = series.doseAgesWeeks[series.doseAgesWeeks.length - 1];
        seriesDoses.push({
          planId: `${template.id}-${series.id}-booster`, seriesId: series.id, nameKey: series.nameKey,
          doseNumber: 0, kind: 'booster',
          date: addMonths(addWeeks(startOfDay(dob!), lastWeeks), series.boosterAfterMonths).toISOString(),
          optional: Boolean(series.optional),
        });
      }
    }
    let ahead = seriesDoses.filter((d) => parseISO(d.date) >= today);
    const missed = seriesDoses.some((d) => d.kind === 'dose' && parseISO(d.date) < today);
    if (ahead.length > 0 && missed && !seriesOnRecord(pet.healthEvents ?? [], series)) {
      // A young pet whose first doses' dates have passed with nothing on record: start the series
      // with a catch-up dose soon, and keep the later doses at least two weeks after it.
      const catchUp = addDays(today, CATCH_UP_DAYS);
      const earliestNext = addDays(catchUp, MIN_DOSE_GAP_DAYS);
      ahead = [
        {
          planId: `${template.id}-${series.id}-catchup`, seriesId: series.id, nameKey: series.nameKey,
          doseNumber: 0, kind: 'catchup', date: catchUp.toISOString(), optional: Boolean(series.optional),
        },
        ...ahead.filter((d) => parseISO(d.date) >= earliestNext),
      ];
    }
    if (ahead.length === 0) {
      if (seriesCovered(pet.healthEvents ?? [], series, now)) continue;
      ahead.push({
        planId: `${template.id}-${series.id}-catchup`, seriesId: series.id, nameKey: series.nameKey,
        doseNumber: 0, kind: 'catchup', date: addDays(today, CATCH_UP_DAYS).toISOString(),
        optional: Boolean(series.optional),
      });
    }
    ahead[ahead.length - 1] = { ...ahead[ahead.length - 1], repeatMonths: series.repeatMonths };
    doses.push(...ahead);
  }
  return doses.sort((a, b) => a.date.localeCompare(b.date));
}
