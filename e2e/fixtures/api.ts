import { APIRequestContext, expect, request } from '@playwright/test';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { ADMIN_STORAGE_STATE, API_URL, BASE_URL, TOKEN_STORAGE_KEY } from './env';
import { sql } from './stack';

export type Role = 'admin' | 'intern' | 'volunteer' | 'checkin';

export interface TestAccount {
  id: number;
  username: string;
  email: string;
  password: string;
  role: Role;
}

/** A staff account as GET /api/settings/users returns it. */
export interface UserAccess {
  id: number;
  username: string;
  email: string;
  role: Role;
  active: boolean;
  /** The member linked to the account, or `null` (stem-acm/ACM-Backend#109). */
  member: LinkedMember | null;
}

/** The linked member of an account in GET /api/settings/users. */
export interface LinkedMember {
  registrationNumber: number;
  firstName: string;
  lastName: string | null;
  photoUrl: string | null;
}

export interface RolePolicy {
  role: Role;
  active: boolean;
  permissions: Record<string, boolean>;
}

interface ApiResult<T> {
  success: boolean;
  message: string;
  data: T;
}

export interface Pagination {
  offset: number;
  limit: number;
  total: number;
  hasMore: boolean;
}

export interface Page<T> {
  data: T[];
  pagination: Pagination;
}

export type Occupation = 'student' | 'unemployed' | 'employee' | 'entrepreneur';

export interface MemberInput {
  firstName: string;
  lastName: string | null;
  title: 'Miss' | 'Mr' | 'Mrs' | null;
  gender: 'male' | 'female' | null;
  birthDate: string | null;
  birthPlace: string | null;
  address: string | null;
  occupation: Occupation | null;
  phoneNumber: string | null;
  studyOrWorkPlace: string | null;
  joinDate: string | null;
}

export interface Member extends MemberInput {
  registrationNumber: number;
  profileImage: string | null;
  /** When the member card was last printed; null: not printed. */
  cardPrintedAt: string | null;
}

export interface CardPrintResult {
  cardPrintedAt: string;
  registrationNumbers: number[];
}

export type DayOfWeek =
  | 'everyday'
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday';

export interface ActivityInput {
  name: string;
  description: string | null;
  emoji: string | null;
  isPeriodic: boolean;
  dayOfWeek: DayOfWeek | null;
  startTime: string;
  endTime: string;
  startDate: string | null;
  endDate: string | null;
  /** Active by default in the API (stem-acm/ACM-Backend#92). */
  isActive?: boolean;
  /** A visitor badge can check in on it (stem-acm/ACM-Backend#56). Off by default. */
  acceptsVisitors?: boolean;
}

export interface Activity extends Partial<Omit<ActivityInput, 'name'>> {
  id: number;
  name: string;
}

export type ScheduleDay =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

/** The check-in schedule as GET /api/settings/checkin-schedule returns it. */
export type CheckinSchedule = Record<
  ScheduleDay,
  { open: boolean; slots: { start: string; end: string }[] }
>;

export interface Checkin {
  id: number;
  registrationNumber: number;
  visitorBadgeId?: number | null;
  activityId: number;
  checkInTime: string;
  checkOutTime: string | null;
  Member?: Member | null;
  VisitorBadge?: { id: number; label: string } | null;
  Activity?: Activity | null;
}

/** A visitor badge (stem-acm/ACM-Backend#56): a numbered badge that names no person. */
export interface VisitorBadge {
  id: number;
  label: string;
  isActive: boolean;
}

/** Content of a visitor badge QR code. */
export interface VisitorQrPayload {
  visitorBadgeId: number;
  signature: string;
}

/** A unique, alphanumeric suffix for test data names. */
export function uniqueSuffix(): string {
  return `${Date.now().toString(36)}${randomBytes(3).toString('hex')}`;
}

/**
 * A client address unique to the caller (format 10.x.y.z). The API trusts one
 * proxy hop, so a request that carries it as X-Forwarded-For counts against
 * its own rate-limit bucket.
 */
export function uniqueClientIp(): string {
  const [a, b, c] = randomBytes(3);
  return `10.${a}.${b}.${c}`;
}

/** A password that satisfies the register rules: 8+ characters, a letter and a digit. */
export function generatePassword(): string {
  return `Pw${randomBytes(12).toString('hex')}9`;
}

/** Reads the admin JWT from the storage state saved by the setup project. */
export function readAdminToken(): string {
  if (!existsSync(ADMIN_STORAGE_STATE)) {
    throw new Error(`${ADMIN_STORAGE_STATE} not found. Run the setup project first.`);
  }
  const state = JSON.parse(readFileSync(ADMIN_STORAGE_STATE, 'utf8')) as {
    origins: { origin: string; localStorage: { name: string; value: string }[] }[];
  };
  const origin = state.origins.find(o => o.origin === new URL(BASE_URL).origin);
  const token = origin?.localStorage.find(item => item.name === TOKEN_STORAGE_KEY)?.value;
  if (!token) {
    throw new Error(`No admin token in ${ADMIN_STORAGE_STATE}.`);
  }
  return token;
}

/** Creates and changes test data through the API with an admin token. */
export class ApiHelper {
  private constructor(private readonly ctx: APIRequestContext) {}

  static async create(
    token: string = readAdminToken(),
    clientIp: string = uniqueClientIp(),
  ): Promise<ApiHelper> {
    const ctx = await request.newContext({
      baseURL: `${API_URL.replace(/\/$/, '')}/`,
      extraHTTPHeaders: { Authorization: `Bearer ${token}`, 'X-Forwarded-For': clientIp },
    });
    return new ApiHelper(ctx);
  }

  async dispose(): Promise<void> {
    await this.ctx.dispose();
  }

  async get<T>(path: string): Promise<T> {
    const response = await this.ctx.get(path);
    expect(
      response.ok(),
      `GET ${path} → ${response.status()} ${await response.text()}`,
    ).toBeTruthy();
    return ((await response.json()) as ApiResult<T>).data;
  }

  /** GET of a paginated list: the rows and the pagination block. */
  async getPage<T>(path: string): Promise<Page<T>> {
    const response = await this.ctx.get(path);
    expect(
      response.ok(),
      `GET ${path} → ${response.status()} ${await response.text()}`,
    ).toBeTruthy();
    const body = (await response.json()) as ApiResult<T[]> & { pagination: Pagination };
    return { data: body.data, pagination: body.pagination };
  }

  /** HTTP status of a GET, without asserting on it. */
  async status(path: string): Promise<number> {
    return (await this.ctx.get(path)).status();
  }

  async post<T>(path: string, data: unknown): Promise<T> {
    const response = await this.ctx.post(path, { data });
    expect(
      response.ok(),
      `POST ${path} → ${response.status()} ${await response.text()}`,
    ).toBeTruthy();
    return ((await response.json()) as ApiResult<T>).data;
  }

  async put<T>(path: string, data: unknown): Promise<T> {
    const response = await this.ctx.put(path, { data });
    expect(
      response.ok(),
      `PUT ${path} → ${response.status()} ${await response.text()}`,
    ).toBeTruthy();
    return ((await response.json()) as ApiResult<T>).data;
  }

  async patch<T>(path: string, data: unknown): Promise<T> {
    const response = await this.ctx.patch(path, { data });
    expect(
      response.ok(),
      `PATCH ${path} → ${response.status()} ${await response.text()}`,
    ).toBeTruthy();
    return ((await response.json()) as ApiResult<T>).data;
  }

  /** PUT without asserting on the outcome: the status and the message of the response. */
  async putRaw(path: string, data: unknown): Promise<{ status: number; message: string }> {
    const response = await this.ctx.put(path, { data });
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    return { status: response.status(), message: body.message ?? '' };
  }

  /** HTTP status of a DELETE, without asserting on it. */
  async deleteStatus(path: string): Promise<number> {
    return (await this.ctx.delete(path)).status();
  }

  async delete(path: string): Promise<void> {
    const response = await this.ctx.delete(path);
    expect(
      response.ok(),
      `DELETE ${path} → ${response.status()} ${await response.text()}`,
    ).toBeTruthy();
  }

  /** Creates a member with complete, unique field values (JSON, no photo). */
  async createMember(overrides: Partial<MemberInput> = {}): Promise<Member> {
    const suffix = uniqueSuffix();
    return this.post<Member>('members', {
      firstName: 'E2e',
      lastName: `Member${suffix}`,
      title: 'Mr',
      gender: 'male',
      birthDate: '2001-02-03',
      birthPlace: 'Mahajanga',
      address: `${suffix} Test street`,
      occupation: 'student',
      phoneNumber: '0341234567',
      studyOrWorkPlace: `E2e place ${suffix}`,
      joinDate: '2024-05-06',
      ...overrides,
    });
  }

  /** Creates a member with a photo, as the app does: multipart form with a `photo` file. */
  async createMemberWithPhoto(
    photo: Buffer,
    overrides: Partial<MemberInput> = {},
  ): Promise<Member> {
    const suffix = uniqueSuffix();
    const values: MemberInput = {
      firstName: 'E2e',
      lastName: `Member${suffix}`,
      title: 'Mr',
      gender: 'male',
      birthDate: '2001-02-03',
      birthPlace: 'Mahajanga',
      address: `${suffix} Test street`,
      occupation: 'student',
      phoneNumber: '0341234567',
      studyOrWorkPlace: `E2e place ${suffix}`,
      joinDate: '2024-05-06',
      ...overrides,
    };
    const fields = Object.fromEntries(
      Object.entries(values).map(([key, value]) => [key, value == null ? '' : String(value)]),
    );
    const response = await this.ctx.post('members', {
      multipart: { ...fields, photo: { name: 'photo.png', mimeType: 'image/png', buffer: photo } },
    });
    expect(
      response.ok(),
      `POST members (multipart) → ${response.status()} ${await response.text()}`,
    ).toBeTruthy();
    return ((await response.json()) as ApiResult<Member>).data;
  }

  /** Deletes a test member (its check-ins and volunteer records go with it). Never a seeded one. */
  async deleteMember(registrationNumber: number): Promise<void> {
    await this.delete(`members/${registrationNumber}`);
  }

  /** Deletes a test member if it still exists (cleanup after a test that may have deleted it). */
  async deleteMemberIfExists(registrationNumber: number): Promise<void> {
    if ((await this.status(`members/${registrationNumber}`)) === 200) {
      await this.deleteMember(registrationNumber);
    }
  }

  async getMember(registrationNumber: number): Promise<Member> {
    return this.get<Member>(`members/${registrationNumber}`);
  }

  /** Records the print of these member cards now, as the Print button of the card viewer does. */
  async markCardsPrinted(registrationNumbers: number[]): Promise<CardPrintResult> {
    return this.post<CardPrintResult>('members/card-prints', { registrationNumbers });
  }

  /**
   * Creates an activity with complete, unique field values (periodic, every day).
   */
  async createActivity(overrides: Partial<ActivityInput> = {}): Promise<Activity> {
    const suffix = uniqueSuffix();
    return this.post<Activity>('activities', {
      name: `E2e activity ${suffix}`,
      description: `E2e description ${suffix}`,
      emoji: '🧪',
      isPeriodic: true,
      dayOfWeek: 'everyday',
      startTime: '08:00:00',
      endTime: '18:00:00',
      startDate: null,
      endDate: null,
      ...overrides,
    });
  }

  /** Activates or deactivates an activity through PUT /api/activities/:id (#204). */
  async setActivityActive(id: number, isActive: boolean): Promise<Activity> {
    return this.put<Activity>(`activities/${id}`, { isActive });
  }

  /** Deletes a test activity (its check-ins go with it). Never a seeded one. */
  async deleteActivity(id: number): Promise<void> {
    await this.delete(`activities/${id}`);
  }

  /** Deletes a test activity if it still exists. */
  async deleteActivityIfExists(id: number): Promise<void> {
    if ((await this.status(`activities/${id}`)) === 200) {
      await this.deleteActivity(id);
    }
  }

  async getActivity(id: number): Promise<Activity> {
    return this.get<Activity>(`activities/${id}`);
  }

  /** Check-ins of a member, from GET /api/checkins?memberId=… (newest first). */
  async getMemberCheckins(registrationNumber: number): Promise<Checkin[]> {
    const { data } = await this.getPage<Checkin>(
      `checkins?limit=100&memberId=${registrationNumber}`,
    );
    return data;
  }

  /** Creates a visitor badge with a unique label (POST /api/visitor-badges). */
  async createVisitorBadge(label = `E2e visitor ${uniqueSuffix()}`): Promise<VisitorBadge> {
    return this.post<VisitorBadge>('visitor-badges', { label });
  }

  /** GET /api/visitor-badges/:id/qr-code: the JSON a printed visitor badge holds. */
  async fetchVisitorQrPayload(id: number): Promise<VisitorQrPayload> {
    return this.get<VisitorQrPayload>(`visitor-badges/${id}/qr-code`);
  }

  /** Deletes a test visitor badge if it still exists. It must have no check-in left. */
  async deleteVisitorBadgeIfExists(id: number): Promise<void> {
    const status = await this.deleteStatus(`visitor-badges/${id}`);
    if (status !== 200 && status !== 404) {
      throw new Error(`DELETE visitor-badges/${id} answered ${status}`);
    }
  }

  /** Visitor check-ins of an activity (GET /api/checkins?kind=visitor&activityId=…). */
  async getVisitorCheckins(activityId: number): Promise<Checkin[]> {
    const { data } = await this.getPage<Checkin>(
      `checkins?limit=100&kind=visitor&activityId=${activityId}`,
    );
    return data;
  }

  async deleteCheckin(id: number): Promise<void> {
    await this.delete(`checkins/${id}`);
  }

  /**
   * Stores a check-in at a chosen past or future time, straight in the throwaway
   * database: the API uses its own clock as the check-in time and refuses a scan outside
   * the opening hours (stem-acm/ACM-Backend#65). Like the API, it writes no audit log.
   */
  async seedCheckin(
    registrationNumber: number,
    activityId: number,
    checkInTime: Date,
    checkOutTime?: Date,
  ): Promise<Checkin> {
    const utc = (date: Date) => `'${date.toISOString()}'::timestamptz AT TIME ZONE 'UTC'`;
    const row = sql(`
      INSERT INTO checkins (registration_number, activity_id, check_in_time, check_out_time)
      VALUES (${Number(registrationNumber)}, ${Number(activityId)}, ${utc(checkInTime)},
              ${checkOutTime ? utc(checkOutTime) : 'NULL'})
      RETURNING id`);
    const id = Number(row);
    return {
      id,
      registrationNumber,
      activityId,
      checkInTime: checkInTime.toISOString(),
      checkOutTime: checkOutTime ? checkOutTime.toISOString() : null,
    };
  }

  /**
   * Scans the member's signed QR payload through POST /api/checkins now: the check-in
   * time is the API clock, so the schedule must be open at this moment.
   */
  async scanCheckin(registrationNumber: number, activityId: number): Promise<Checkin> {
    const qr = await this.get<{ registrationNumber: number; signature: string }>(
      `members/registration/${registrationNumber}/qr-code`,
    );
    return this.post<Checkin>('checkins', {
      registrationNumber: qr.registrationNumber,
      signature: qr.signature,
      activityId,
    });
  }

  /** Creates a staff account through POST /api/auth/register with a generated password. */
  async createUser(role: Role, prefix = 'e2e'): Promise<TestAccount> {
    const suffix = uniqueSuffix();
    const username = `${prefix}${role}${suffix}`;
    const email = `${username}@e2e.test`;
    const password = generatePassword();
    const created = await this.post<{ id: number }>('auth/register', {
      username,
      email,
      password,
      role,
    });
    return { id: created.id, username, email, password, role };
  }

  /**
   * PUT /api/settings/users/:id. `memberId` sets the linked member, `null` removes the link,
   * absent leaves it. Never call it on the seeded admin.
   */
  async updateUser(id: number, changes: { role: Role; active: boolean; memberId?: number | null }) {
    return this.put(`settings/users/${id}`, changes);
  }

  async getUsers(): Promise<UserAccess[]> {
    return this.get<UserAccess[]>('settings/users');
  }

  async getUserByName(username: string): Promise<UserAccess | undefined> {
    return (await this.getUsers()).find(user => user.username === username);
  }

  async getRolePolicies(): Promise<RolePolicy[]> {
    return this.get<RolePolicy[]>('settings/roles');
  }

  async getRolePolicy(role: Role): Promise<RolePolicy> {
    const policy = (await this.getRolePolicies()).find(p => p.role === role);
    if (!policy) throw new Error(`No policy for role ${role}`);
    return policy;
  }

  async saveRolePolicy(
    role: Role,
    policy: { active: boolean; permissions: Record<string, boolean> },
  ) {
    return this.put<RolePolicy>(`settings/roles/${role}`, policy);
  }

  async getCheckinSchedule(): Promise<CheckinSchedule> {
    return this.get<CheckinSchedule>('settings/checkin-schedule');
  }

  /** PUT /api/settings/checkin-schedule: replaces the whole schedule. */
  async saveCheckinSchedule(schedule: CheckinSchedule): Promise<CheckinSchedule> {
    return this.put<CheckinSchedule>('settings/checkin-schedule', schedule);
  }

  /** GET /api/settings/timezone: the time zone of the app (IANA name). */
  async getTimezone(): Promise<string> {
    return (await this.get<{ timezone: string }>('settings/timezone')).timezone;
  }

  /** PUT /api/settings/timezone. */
  async saveTimezone(timezone: string): Promise<string> {
    return (await this.put<{ timezone: string }>('settings/timezone', { timezone })).timezone;
  }

  /** GET /api/checkins/schedule: what the kiosk reads, the time zone and the schedule. */
  async getKioskSchedule(): Promise<{ timezone: string; schedule: CheckinSchedule }> {
    return this.get<{ timezone: string; schedule: CheckinSchedule }>('checkins/schedule');
  }
}

/**
 * POST /api/auth/login from its own client address, without asserting on the
 * outcome: the status, the message and the token (null when refused).
 */
export async function apiLogin(
  username: string,
  password: string,
): Promise<{ status: number; message: string; token: string | null }> {
  const ctx = await request.newContext({
    baseURL: `${API_URL}/`,
    extraHTTPHeaders: { 'X-Forwarded-For': uniqueClientIp() },
  });
  try {
    const response = await ctx.post('auth/login', { data: { username, password } });
    const body = (await response.json().catch(() => ({}))) as ApiResult<{ token?: string } | null>;
    return {
      status: response.status(),
      message: body.message ?? '',
      token: body.data?.token ?? null,
    };
  } finally {
    await ctx.dispose();
  }
}
