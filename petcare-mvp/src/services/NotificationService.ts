import Constants from 'expo-constants';
import { Pet } from '../types/PetCare';
import { parseISO, isFuture, subDays } from 'date-fns';

// expo-notifications push token support was removed from Expo Go in SDK 53.
// We load the module lazily so Expo Go never triggers the push registration.
const isExpoGo = Constants.appOwnership === 'expo';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let N: any = null;

function getNotifications() {
  if (isExpoGo) return null;
  if (!N) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      N = require('expo-notifications');
      N.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: false,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
    } catch {
      N = null;
    }
  }
  return N;
}

export async function requestNotificationPermission(): Promise<boolean> {
  const Notifications = getNotifications();
  if (!Notifications) return false;
  try {
    const existing = (await Notifications.getPermissionsAsync()) as { granted: boolean; status: string };
    if (existing.granted || existing.status === 'granted') return true;
    const newPerm = (await Notifications.requestPermissionsAsync()) as { granted: boolean; status: string };
    return newPerm.granted || newPerm.status === 'granted';
  } catch {
    return false;
  }
}

export async function cancelRemindersByPrefix(prefix: string): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    if (typeof Notifications.getAllScheduledNotificationsAsync === 'function') {
      const all = (await Notifications.getAllScheduledNotificationsAsync()) as Array<{ identifier: string }>;
      for (const item of all) {
        if (item.identifier?.startsWith(prefix)) {
          await Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {});
        }
      }
    }
  } catch {
    // Ignore cancellation errors on unsupported environments
  }
}

export async function scheduleVaccineReminders(pets: Pet[]): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await cancelRemindersByPrefix('vaccine-');
    for (const pet of pets) {
      for (const event of pet.healthEvents) {
        if (event.type === 'vaccine' && event.nextDueDate) {
          const due = parseISO(event.nextDueDate);
          const reminder = subDays(due, 3);
          if (isFuture(reminder)) {
            const identifier = `vaccine-${pet.id}-${event.id}`;
            await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
            await Notifications.scheduleNotificationAsync({
              identifier,
              content: {
                title: `🐾 ${pet.name} — Vaccine Due Soon`,
                body: `${event.title} is due in 3 days`,
                data: { petId: pet.id, eventId: event.id },
              },
              trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: reminder },
            });
          }
        }
      }
    }
  } catch {
    // Ignore scheduling errors
  }
}

export async function scheduleDailyFeedingReminder(hour: number, minute: number): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    const id = 'daily-feeding';
    await Notifications.cancelScheduledNotificationAsync(id).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: {
        title: '🍖 Time to feed your pets!',
        body: "Don't forget to log today's meal.",
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour, minute },
    });
  } catch {
    // Ignore scheduling errors
  }
}

export async function cancelDailyFeedingReminder(): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await Notifications.cancelScheduledNotificationAsync('daily-feeding').catch(() => {});
  } catch {
    // Ignore cancellation errors
  }
}

export async function cancelAllReminders(): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch {
    // Ignore cancellation errors
  }
}

export async function scheduleBirthdayReminders(pets: Pet[]): Promise<void> {
  const Notifications = getNotifications();
  if (!Notifications) return;
  try {
    await cancelRemindersByPrefix('birthday-');
    for (const pet of pets) {
      if (!pet.dateOfBirth) continue;
      const dob = parseISO(pet.dateOfBirth);
      const now = new Date();
      let nextBirthday = new Date(now.getFullYear(), dob.getMonth(), dob.getDate());
      if (nextBirthday <= now) nextBirthday = new Date(now.getFullYear() + 1, dob.getMonth(), dob.getDate());
      const identifier = `birthday-${pet.id}`;
      await Notifications.cancelScheduledNotificationAsync(identifier).catch(() => {});
      await Notifications.scheduleNotificationAsync({
        identifier,
        content: {
          title: `🎂 Happy Birthday, ${pet.name}!`,
          body: `Today is ${pet.name}'s birthday! Give them extra love!`,
          data: { petId: pet.id },
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: nextBirthday },
      });
    }
  } catch {
    // Ignore scheduling errors
  }
}
