import { zoneDate } from './checkin-schedule.util';

/** The `MM-DD` day of an instant, in the time zone of the app or in the device zone. */
function monthDay(now: Date, timeZone?: string | null): string {
  if (timeZone) return zoneDate(now, timeZone).date.slice(5);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** True from 1 December to 6 January (Epiphany), both included. */
export function isChristmasSeason(now: Date, timeZone?: string | null): boolean {
  const day = monthDay(now, timeZone);
  return day >= '12-01' || day <= '01-06';
}

/** True on Christmas Eve and Christmas Day. */
export function isChristmasDay(now: Date, timeZone?: string | null): boolean {
  const day = monthDay(now, timeZone);
  return day === '12-24' || day === '12-25';
}

/** The leaving-time secret: 12:25, the 25th of the 12th month. */
export function isChristmasTime(hour: number, minute: number): boolean {
  return hour === 12 && minute === 25;
}
