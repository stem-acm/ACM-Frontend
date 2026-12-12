import { TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import dayjs from 'dayjs';
import {
  AUDIT_LOG_TYPES,
  AuditLog,
  AuditLogEntity,
  AuditLogType,
} from '@/app/interfaces/audit-log';
import { AuditLogText, VOLUNTEER_WITHOUT_MEMBER_LABEL } from './audit-log.util';

const CHECK_IN = '2026-11-10T06:30:00.000Z';

function row(
  type: AuditLogType,
  entity: AuditLogEntity,
  changes: Record<string, unknown>,
  extra: Partial<AuditLog> = {},
): AuditLog {
  return {
    id: 1,
    createdAt: '2026-11-13T07:42:00.000Z',
    actorId: 1,
    actorUsername: 'hery',
    actorRole: 'admin',
    type,
    entity,
    entityId: '7',
    entityLabel: 'label',
    parentEntity: null,
    parentId: null,
    parentLabel: null,
    changes,
    ...extra,
  };
}

const change = (before: unknown, after: unknown) => ({ before, after });

/** One log row for each of the 32 log types, with its expected English sentence. */
function cases(): [AuditLog, string][] {
  const checkIn = dayjs(CHECK_IN).format('DD / MM / YYYY, HH:mm');
  return [
    [row('user.created', 'users', { id: 7, role: 'intern' }), 'Account created with role Intern'],
    [
      row('user.profile_updated', 'users', {
        username: change('tiana', 'tiana2'),
        email: change('a@x.mg', 'b@x.mg'),
      }),
      'Changed: Username, Email',
    ],
    [row('user.password_changed', 'users', {}), 'Password changed'],
    [
      row('user.role_changed', 'users', { role: change('intern', 'volunteer') }),
      'Role: Intern to Volunteer',
    ],
    [
      row('user.activation_changed', 'users', { active: change(true, false) }),
      'Status: Active to Inactive',
    ],
    [
      row('user.member_link_changed', 'users', { memberId: change(null, 3948) }),
      'Linked member: Empty to 3948',
    ],
    [
      row('role_policy.created', 'role_policies', { 'members.delete': change(false, true) }),
      'First save, 1 permission differs from the defaults',
    ],
    [
      row('role_policy.permissions_changed', 'role_policies', {
        'members.delete': change(true, false),
        'books.update': change(false, true),
        'checkins.delete': change(true, false),
      }),
      '3 permissions changed: 1 granted, 2 removed',
    ],
    [
      row('role_policy.activation_changed', 'role_policies', { active: change(true, false) }),
      'Role status: Active to Inactive',
    ],
    [row('member.created', 'members', { firstName: 'Kanto' }), 'New member'],
    [
      row('member.updated', 'members', {
        phoneNumber: change('034', '032'),
        occupation: change('student', 'employee'),
      }),
      '2 fields changed: Occupation, Phone Number',
    ],
    [row('member.deleted', 'members', { firstName: 'Tojo' }), 'Member removed'],
    [
      row('member.badge_verified', 'members', { status: 'CHECKED_IN', slot: 'am', checkinId: 12 }),
      'Badge checked: CHECKED_IN',
    ],
    [
      row('card_print', 'members', {
        cardPrintedAt: change(null, '2026-11-13T07:42:00.000Z'),
      }),
      'Card printed',
    ],
    [
      row('activity.created', 'activities', { startTime: '14:00:00', endTime: '16:00:00' }),
      'New activity, 14:00 to 16:00',
    ],
    [
      row('activity.updated', 'activities', { dayOfWeek: change('monday', 'friday') }),
      '1 field changed: Day of Week',
    ],
    [row('activity.deleted', 'activities', { name: 'Chess' }), 'Activity removed'],
    [
      row('checkin.deleted', 'checkins', { checkInTime: CHECK_IN }),
      `Check-in of ${checkIn} removed`,
    ],
    [
      row(
        'checkin.cascade_deleted',
        'checkins',
        { checkInTime: CHECK_IN },
        { parentEntity: 'activities', parentId: '4', parentLabel: 'English Club' },
      ),
      `Check-in of ${checkIn} removed with activity English Club`,
    ],
    [row('volunteer.created', 'volunteers', { id: 3 }), 'New volunteer'],
    [
      row('volunteer.updated', 'volunteers', {
        joinDate: change(null, '2026-01-01'),
        expirationDate: change(null, '2027-01-01'),
      }),
      '2 fields changed: Join date, Expiration Date',
    ],
    [row('volunteer.deleted', 'volunteers', { id: 3 }), 'Volunteer removed'],
    [
      row(
        'volunteer.cascade_deleted',
        'volunteers',
        { id: 3 },
        { parentEntity: 'members', parentId: '188', parentLabel: 'RANDRIA Tojo' },
      ),
      'Volunteer removed with member RANDRIA Tojo',
    ],
    [
      row('book_loan.created', 'book_loans', {
        borrowingDate: '2026-11-13',
        expectedReturnDate: '2026-11-27',
      }),
      'Lent on 13 / 11 / 2026, due 27 / 11 / 2026',
    ],
    [
      row('book_loan.updated', 'book_loans', { bookTitle: change('A', 'B') }),
      '1 field changed: Book title',
    ],
    [
      row('book_loan.returned', 'book_loans', {
        effectiveReturnDate: change(null, '2026-11-13'),
      }),
      'Returned on 13 / 11 / 2026',
    ],
    [
      row(
        'checkin_schedule.updated',
        'app_settings',
        {
          sunday: change(
            {
              open: true,
              slots: [
                { start: '08:00', end: '12:00' },
                { start: '15:00', end: '18:00' },
              ],
            },
            { open: false, slots: [] },
          ),
        },
        { entityId: 'checkin_schedule', entityLabel: 'checkin_schedule' },
      ),
      '1 day changed: Sunday',
    ],
    [
      row(
        'timezone.updated',
        'app_settings',
        { timezone: change('Indian/Antananarivo', 'UTC') },
        { entityId: 'timezone', entityLabel: 'timezone' },
      ),
      'Time zone: Indian/Antananarivo to UTC',
    ],
    [
      row('visitor_badge.created', 'visitor_badges', {
        id: 7,
        label: 'Visitor 07',
        isActive: true,
      }),
      'New visitor badge',
    ],
    [
      row('visitor_badge.updated', 'visitor_badges', {
        label: change('Visitor 07', 'School group A'),
        isActive: change(true, false),
      }),
      '2 fields changed: Label, Status',
    ],
    [
      row('visitor_badge.deleted', 'visitor_badges', { id: 7, label: 'Visitor 07' }),
      'Visitor badge removed',
    ],
    [
      row('visitor_badge.verified', 'visitor_badges', {
        status: 'NOT_CHECKED_IN',
        slot: 'morning',
        checkinId: null,
      }),
      'Visitor badge checked: NOT_CHECKED_IN',
    ],
  ];
}

async function loadTranslations(translate: TranslateService, lang: string): Promise<void> {
  const response = await fetch(`/assets/i18n/${lang}.json`);
  translate.setTranslation(lang, await response.json());
}

describe('AuditLogText', () => {
  let text: AuditLogText;
  let translate: TranslateService;

  beforeEach(async () => {
    TestBed.configureTestingModule({ imports: [TranslateModule.forRoot()] });
    translate = TestBed.inject(TranslateService);
    for (const lang of ['en', 'fr', 'mg']) await loadTranslations(translate, lang);
    translate.use('en');
    text = TestBed.inject(AuditLogText);
  });

  it('covers the 32 log types', () => {
    expect(cases().map(([log]) => log.type)).toEqual([...AUDIT_LOG_TYPES]);
  });

  for (const type of AUDIT_LOG_TYPES) {
    it(`writes the sentence of ${type}`, () => {
      const [log, expected] = cases().find(([item]) => item.type === type)!;
      expect(text.sentence(log)).toBe(expected);
    });
  }

  it('has a translated sentence and type name for each log type in fr and mg', () => {
    for (const lang of ['fr', 'mg']) {
      translate.use(lang);
      for (const [log] of cases()) {
        const sentence = text.sentence(log);
        expect(sentence).not.toContain('auditLog.');
        expect(sentence).not.toContain('{{');
        expect(translate.instant(`auditLog.types.${log.type}`)).not.toContain('auditLog.');
      }
    }
  });

  it('names the visitor badge fields, statuses and permission (#138)', () => {
    expect(text.fieldLabel('visitor_badges', 'label')).toBe('Label');
    expect(text.formatValue('visitor_badges', 'isActive', false)).toBe('Inactive');
    expect(text.fieldLabel('activities', 'acceptsVisitors')).toBe('Accepts visitors');
    expect(text.fieldLabel('role_policies', 'visitors.badges')).toBe(
      'Visitor badges - Manage and print',
    );
    expect(text.entityName('visitor_badges')).toBe('Visitor badge');
  });

  it('uses the plural form for French counts', () => {
    translate.use('fr');
    const [single] = cases().find(([log]) => log.type === 'activity.updated')!;
    const [several] = cases().find(([log]) => log.type === 'member.updated')!;
    expect(text.sentence(single)).toBe('1 champ modifié : Jour de la semaine');
    expect(text.sentence(several)).toBe('2 champs modifiés : Profession, Numéro de téléphone');
  });

  it('formats roles, statuses, permissions, days and dates', () => {
    expect(text.formatValue('users', 'role', 'volunteer')).toBe('Volunteer');
    expect(text.formatValue('role_policies', 'active', false)).toBe('Inactive');
    expect(text.fieldLabel('role_policies', 'checkins.view')).toBe(
      'Check-ins - History and live updates',
    );
    expect(text.fieldLabel('role_policies', 'checkins.verify')).toBe('Check-ins - Mobile app');
    expect(text.formatValue('role_policies', 'members.delete', true)).toBe('Allowed');
    expect(text.formatValue('activities', 'dayOfWeek', 'wednesday')).toBe('Wednesday');
    expect(text.formatValue('members', 'joinDate', '2026-02-03')).toBe('03 / 02 / 2026');
    expect(text.formatValue('members', 'phoneNumber', null)).toBe('Empty');
    expect(text.fieldLabel('members', 'unknownColumn')).toBe('unknownColumn');
  });

  it('formats the days of the check-in schedule', () => {
    expect(text.fieldLabel('app_settings', 'sunday')).toBe('Sunday');
    expect(
      text.formatValue('app_settings', 'monday', {
        open: true,
        slots: [
          { start: '08:00', end: '12:00' },
          { start: '15:00', end: '18:00' },
        ],
      }),
    ).toBe('08:00–12:00, 15:00–18:00');
    expect(text.formatValue('app_settings', 'sunday', { open: false, slots: [] })).toBe('Closed');

    const [updated] = cases().find(([log]) => log.type === 'checkin_schedule.updated')!;
    expect(text.detail(updated)).toEqual({
      mode: 'diff',
      rows: [{ label: 'Sunday', before: '08:00–12:00, 15:00–18:00', after: 'Closed' }],
    });
    const several = row('checkin_schedule.updated', 'app_settings', {
      sunday: change({ open: false, slots: [] }, { open: true, slots: [] }),
      monday: change({ open: false, slots: [] }, { open: true, slots: [] }),
    });
    expect(text.sentence(several)).toBe('2 days changed: Monday, Sunday');
  });

  it('chooses the badge family and the detail of each log row', () => {
    expect(text.actionFamily('member.created')).toBe('create');
    expect(text.actionFamily('book_loan.returned')).toBe('update');
    expect(text.actionFamily('member.deleted')).toBe('delete');
    expect(text.actionFamily('checkin.cascade_deleted')).toBe('cascade');

    const [password] = cases().find(([log]) => log.type === 'user.password_changed')!;
    expect(text.detail(password)).toEqual({ mode: 'password' });

    const [updated] = cases().find(([log]) => log.type === 'member.updated')!;
    expect(text.detail(updated)).toEqual({
      mode: 'diff',
      rows: [
        { label: 'Occupation', before: 'student', after: 'employee' },
        { label: 'Phone Number', before: '034', after: '032' },
      ],
    });

    const [created] = cases().find(([log]) => log.type === 'role_policy.created')!;
    expect(text.detail(created).mode).toBe('diff');
    const [deleted] = cases().find(([log]) => log.type === 'member.deleted')!;
    expect(text.detail(deleted)).toEqual({
      mode: 'snapshot',
      rows: [{ label: 'First Name', value: 'Tojo' }],
    });
  });

  it('writes a reprint with the date of the previous print', () => {
    const previous = '2026-11-01T09:15:00.000Z';
    const reprint = row('card_print', 'members', {
      cardPrintedAt: change(previous, '2026-11-13T07:42:00.000Z'),
    });
    const previousText = dayjs(previous).format('DD / MM / YYYY, HH:mm');
    expect(text.sentence(reprint)).toBe(`Card printed again, previous print: ${previousText}`);
    expect(text.actionFamily('card_print')).toBe('update');
    expect(text.detail(reprint)).toEqual({
      mode: 'diff',
      rows: [
        {
          label: 'Card printed at',
          before: previousText,
          after: dayjs('2026-11-13T07:42:00.000Z').format('DD / MM / YYYY, HH:mm'),
        },
      ],
    });
    expect(text.formatValue('members', 'cardPrintedAt', previous)).toBe(previousText);
  });

  it('translates the fixed labels the server writes', () => {
    expect(
      text.recordLabel(row('role_policy.created', 'role_policies', {}, { entityLabel: 'intern' })),
    ).toBe('Intern');
    expect(
      text.recordLabel(
        row('volunteer.created', 'volunteers', {}, { entityLabel: VOLUNTEER_WITHOUT_MEMBER_LABEL }),
      ),
    ).toBe('Volunteer without member');
    expect(
      text.recordLabel(
        row('checkin_schedule.updated', 'app_settings', {}, { entityLabel: 'checkin_schedule' }),
      ),
    ).toBe('Check-in hours');
    expect(
      text.recordLabel(row('timezone.updated', 'app_settings', {}, { entityLabel: 'timezone' })),
    ).toBe('Time zone');
  });

  it('shows the time zone of the app as its IANA name', () => {
    expect(text.fieldLabel('app_settings', 'timezone')).toBe('Time zone');
    expect(text.formatValue('app_settings', 'timezone', 'Indian/Antananarivo')).toBe(
      'Indian/Antananarivo',
    );
    const [updated] = cases().find(([log]) => log.type === 'timezone.updated')!;
    expect(text.detail(updated)).toEqual({
      mode: 'diff',
      rows: [{ label: 'Time zone', before: 'Indian/Antananarivo', after: 'UTC' }],
    });
    translate.use('fr');
    expect(text.sentence(updated)).toBe('Fuseau horaire : Indian/Antananarivo vers UTC');
  });
});
