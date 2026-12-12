import { User } from './user';

export type DayOfWeek =
  | 'everyday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday';

export interface Activity {
  id?: number;
  name: string;
  description?: string | null;
  emoji?: string | null;
  isPeriodic: boolean;
  dayOfWeek?: DayOfWeek | null;
  startDate?: string | null;
  endDate?: string | null;
  startTime: string;
  endTime: string;
  /**
   * An inactive activity stays in the admin list with its check-ins, but the check-in page
   * no longer offers it (#204). The API makes new activities active by default.
   */
  isActive: boolean;
  /**
   * A visitor badge can check in only on an activity that accepts visitors (#138). The API
   * makes new activities refuse visitors by default.
   */
  acceptsVisitors?: boolean;
  /** Number of check-ins of the activity. Only in the list of activities. */
  checkinCount?: number;
  createdBy?: number;
  user?: User;
  createdAt?: Date;
  updatedAt?: Date;
}

/** The dates of an activity compared with today: started and not ended, not started, ended. */
export type ActivityPeriod = 'current' | 'upcoming' | 'ended';

/** Filters of the list of activities. A filter left out does not filter. */
export interface ActivityFilters {
  isActive?: boolean;
  isPeriodic?: boolean;
  /** A day gives its activities and those of every day; `everyday` gives only the latter. */
  dayOfWeek?: DayOfWeek;
  period?: ActivityPeriod;
}
