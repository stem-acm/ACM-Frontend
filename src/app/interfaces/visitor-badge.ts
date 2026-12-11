/**
 * A visitor badge (#138): a numbered badge that names no person. It can be used several
 * times, on the activities that accept visitors.
 */
export interface VisitorBadge {
  id: number;
  label: string;
  isActive: boolean;
  createdBy?: number | null;
  createdAt?: string;
  updatedAt?: string;
  /** The time of the last check-in of the badge; null when it was never used. */
  lastCheckinAt?: string | null;
  /** The number of check-ins of the badge. A badge with check-ins cannot be deleted. */
  checkinCount?: number;
}

/** The content of the QR code of a visitor badge. */
export interface VisitorBadgeQRCodeData {
  visitorBadgeId: number;
  signature: string;
}
