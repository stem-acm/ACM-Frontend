export interface User {
  createdAt: string;
  email: string;
  id: number;
  updatedAt: string;
  username: string;
  role: 'admin' | 'intern' | 'volunteer' | 'checkin';
  active: boolean;
  permissions: Record<string, boolean>;
  /** When the session ends at the latest (the daily reset of the `checkin` role), or `null`. */
  sessionExpiresAt?: string | null;
}
