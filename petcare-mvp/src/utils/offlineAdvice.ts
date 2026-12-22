import { addDays, differenceInCalendarDays, isValid, parseISO, subDays } from 'date-fns';
import type { TranslationKey } from '../i18n/translations';
import { fill } from '../i18n/translate';
import { Pet } from '../types/PetCare';
import { breedTipKey } from './breedTips';
import { isSameLocalDay, vaccineDueDate } from './todayItems';

export type AdvicePriority = 'low' | 'medium' | 'high';

export interface AdviceItem {
  id: string;
  icon: string;
  title: string;
  body: string;
  priority: AdvicePriority;
}

type T = (key: TranslationKey) => string;

/**
 * Tips worked out on the phone from the pet's own records, with no AI and no network. Each tip
 * points at something in the records (a symptom, an overdue task, today's water), apart from
 * one general breed tip. There is no tip based on weight alone, because a heavy weight is
 * normal for many breeds.
 */
export function buildOfflineAdvice(pet: Pet, t: T, now: Date = new Date()): AdviceItem[] {
  const items: AdviceItem[] = [];

  const recentSevere = (pet.symptoms ?? []).filter((s) => s.severity === 'severe' && parseISO(s.date) >= subDays(now, 7));
  if (recentSevere.length > 0) {
    items.push({
      id: 'symptom-severe', icon: 'warning-outline', priority: 'high',
      title: t('adviceSymptomTitle'),
      body: fill(t('adviceSymptomBody'), { name: pet.name, n: recentSevere.length, desc: recentSevere[0].description }),
    });
  }

  const overdueTasks = (pet.careTasks ?? []).filter((task) => {
    if (!task.lastDone) return true;
    const last = parseISO(task.lastDone);
    if (!isValid(last)) return true;
    return differenceInCalendarDays(now, addDays(last, task.frequencyDays)) > 0;
  });
  if (overdueTasks.length > 0) {
    items.push({
      id: 'care-overdue', icon: 'checkmark-circle-outline', priority: 'high',
      title: t('adviceCareTitle'),
      body: fill(t('adviceCareBody'), { n: overdueTasks.length, names: overdueTasks.map((x) => x.name).slice(0, 3).join(', ') }),
    });
  }

  const recentActivity = (pet.activityLogs ?? []).some((l) => parseISO(l.date) >= subDays(now, 3));
  if (!recentActivity && pet.type !== 'cat') {
    items.push({
      id: 'activity-1', icon: 'walk-outline', priority: 'medium',
      title: t('adviceActivityTitle'),
      body: fill(t('adviceActivityBody'), { name: pet.name }),
    });
  }

  const upcoming = (pet.healthEvents ?? [])
    .map((e) => ({ e, due: vaccineDueDate(e) }))
    .filter((x): x is { e: typeof x.e; due: string } => Boolean(x.due))
    .map((x) => ({ ...x, days: differenceInCalendarDays(parseISO(x.due), now) }))
    .filter((x) => x.days >= 0 && x.days <= 30)
    .sort((a, b) => a.days - b.days)[0];
  if (upcoming) {
    items.push({
      id: `vaccine-${upcoming.e.id}`, icon: 'medical-outline', priority: upcoming.days <= 7 ? 'high' : 'medium',
      title: t('adviceVaccineTitle'),
      body: fill(t('adviceVaccineBody'), { title: upcoming.e.title, n: upcoming.days }),
    });
  }

  const lastGroom = (pet.groomingLogs ?? []).map((g) => parseISO(g.date)).filter(isValid).sort((a, b) => b.getTime() - a.getTime())[0];
  if (!lastGroom || differenceInCalendarDays(now, lastGroom) > 14) {
    items.push({
      id: 'groom-1', icon: 'cut-outline', priority: 'low',
      title: t('adviceGroomTitle'), body: t('adviceGroomBody'),
    });
  }

  // Local day, not UTC: in Istanbul the UTC date is still yesterday until 03:00.
  const todayWater = (pet.waterLogs ?? []).filter((l) => isSameLocalDay(l.date, now)).reduce((s, l) => s + l.servings, 0);
  if (todayWater < (pet.waterTargetServings || 4) / 2) {
    items.push({
      id: 'water-1', icon: 'water-outline', priority: 'medium',
      title: t('adviceWaterTitle'),
      body: fill(t('adviceWaterBody'), { name: pet.name }),
    });
  }

  items.push({
    id: 'breed-tip', icon: 'paw-outline', priority: 'low',
    title: pet.breed ? fill(t('adviceBreedTitle'), { breed: pet.breed }) : t('nutritionTip'),
    body: t(breedTipKey(pet.breed ?? '')),
  });

  return items;
}
