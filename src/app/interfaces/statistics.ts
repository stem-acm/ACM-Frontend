import { Checkin } from './checkin';

/** The status of an activity of today, from the clock of the server. */
export type TodayActivityStatus = 'ended' | 'now' | 'next' | 'later';

/** One activity of today, sorted by start time. */
export interface TodayActivity {
  id: number;
  name: string;
  emoji: string | null;
  /** `HH:mm:ss`. */
  startTime: string;
  endTime: string;
  /** Check-ins of today for the activity. */
  checkinCount: number;
  status: TodayActivityStatus;
}

/**
 * `GET /api/dashboard`. Each part that the role cannot read is empty or zero: `checkins`,
 * `visitsToday` and `inRoom` need `checkins.view`; `members`, `cardsToPrint` and
 * `profilesToComplete` need `members.view`; `activities` and `todayActivities` need
 * `activities.view`; `overdueLoans` needs `books.view`.
 */
export interface Statistics {
  checkins: Checkin[];
  members: number;
  activities: number;
  visitsToday: number;
  inRoom: number;
  overdueLoans: { count: number; oldestDaysLate: number | null };
  cardsToPrint: number;
  profilesToComplete: number;
  todayActivities: TodayActivity[];
}
