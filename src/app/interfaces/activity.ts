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
  /** Number of check-ins of the activity. Only in the list of activities. */
  checkinCount?: number;
  createdBy?: number;
  user?: User;
  createdAt?: Date;
  updatedAt?: Date;
}
