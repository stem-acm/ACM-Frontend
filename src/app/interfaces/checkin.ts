import { Activity } from './activity';
import { Member } from './member';

/** The visitor badge of a check-in, as the API gives it beside `Member` (#138). */
export interface CheckinVisitorBadge {
  id: number;
  label: string;
}

/**
 * A check-in of a member or of a visitor badge (#138). A member check-in has a
 * `registrationNumber` and a `Member`; a visitor check-in has a `visitorBadgeId` and a
 * `VisitorBadge`, and its `Member` is null.
 */
export interface Checkin {
  createdAt?: Date | string;
  id?: number;
  registrationNumber?: number | null;
  visitorBadgeId?: number | null;
  signature?: string;
  activityId: number;
  checkInTime: Date;
  checkOutTime?: Date;
  visitReason?: string;
  Member?: Member | null;
  VisitorBadge?: CheckinVisitorBadge | null;
  Activity?: Activity;
}

/** The body of `POST /api/checkins`: the content of a member badge or of a visitor badge. */
export type CheckinRequest = {
  activityId: number;
  checkInTime?: Date;
  checkOutTime?: Date;
  signature: string;
} & ({ registrationNumber: number } | { visitorBadgeId: number });

/** True for the check-in of a visitor badge (#138). */
export function isVisitorCheckin(checkin: Pick<Checkin, 'visitorBadgeId' | 'VisitorBadge'>) {
  return checkin.visitorBadgeId != null || checkin.VisitorBadge != null;
}
