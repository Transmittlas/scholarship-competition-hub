/** All "days until deadline" arithmetic is done on calendar dates in this zone (ITB is in Bandung, UTC+7). */
export const APP_TIME_ZONE = "Asia/Jakarta";

export function todayInAppZone(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function daysBetween(laterDate: string, earlierDate: string): number {
  return Math.round((Date.parse(`${laterDate}T00:00:00Z`) - Date.parse(`${earlierDate}T00:00:00Z`)) / 86_400_000);
}
