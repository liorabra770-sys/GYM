/* ============================================================
   GYM – קריאת צעדים מ-Apple Health (HealthKit)
   דורש: react-native-health + Development Build (לא Expo Go)
   ============================================================ */
import { Platform } from 'react-native';
import AppleHealthKit, { HealthKitPermissions, HealthValue } from 'react-native-health';

export interface DaySteps {
  date: string;   // YYYY-MM-DD לפי שעון המכשיר
  steps: number;
}

const permissions: HealthKitPermissions = {
  permissions: {
    read: [AppleHealthKit.Constants.Permissions.StepCount],
    write: [],
  },
};

let initialized = false;

const pad = (n: number): string => String(n).padStart(2, '0');
const localDay = (d: Date): string => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** מבקש הרשאת קריאה לצעדים. iOS מציג את חלון ההרשאה רק בפעם הראשונה. */
export function initHealthKit(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (Platform.OS !== 'ios') {
      reject(new Error('Apple Health זמין רק באייפון'));
      return;
    }
    if (initialized) {
      resolve();
      return;
    }
    AppleHealthKit.initHealthKit(permissions, (error: string) => {
      if (error) {
        reject(new Error('אין הרשאה לקרוא צעדים מ-Apple Health'));
        return;
      }
      initialized = true;
      resolve();
    });
  });
}

/** מחזיר את סך הצעדים לכל יום ב-X הימים האחרונים (כולל היום). ימים בלי נתונים לא נכללים. */
export function getDailySteps(days = 7): Promise<DaySteps[]> {
  const end = new Date();
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (days - 1));

  return new Promise((resolve, reject) => {
    AppleHealthKit.getDailyStepCountSamples(
      { startDate: start.toISOString(), endDate: end.toISOString(), includeManuallyAdded: true },
      (err: unknown, results: HealthValue[]) => {
        if (err) {
          reject(new Error('קריאת הצעדים מ-Apple Health נכשלה'));
          return;
        }
        const byDay = new Map<string, number>();
        (results || []).forEach(r => {
          const day = localDay(new Date(r.startDate));
          byDay.set(day, (byDay.get(day) || 0) + (Number(r.value) || 0));
        });
        resolve(
          Array.from(byDay.entries())
            .map(([date, steps]) => ({ date, steps: Math.round(steps) }))
            .sort((a, b) => (a.date < b.date ? -1 : 1)),
        );
      },
    );
  });
}
