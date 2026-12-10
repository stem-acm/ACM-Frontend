import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject } from 'rxjs';
import { TranslateService } from '@ngx-translate/core';

import { HomeComponent } from './home.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { DashboardService } from '@/app/services/dashboard.service';
import { SseService } from '@/app/services/sse.service';
import { AuthService } from '@/app/services/auth.service';
import { AppComponent } from '@/app/app.component';
import { Statistics, TodayActivity, TodayActivityStatus } from '@/app/interfaces/statistics';
import { Checkin } from '@/app/interfaces/checkin';
import { Member } from '@/app/interfaces/member';

function activity(
  id: number,
  status: TodayActivityStatus,
  startTime: string,
  endTime: string,
  checkinCount = 0,
): TodayActivity {
  return { id, name: `Activity ${id}`, emoji: null, startTime, endTime, checkinCount, status };
}

function checkin(id: number, activityId: number, checkOutTime?: Date): Checkin {
  return {
    id,
    registrationNumber: 100 + id,
    signature: '',
    activityId,
    checkInTime: new Date(),
    checkOutTime,
    Member: { registrationNumber: 100 + id, firstName: `First${id}`, lastName: 'Last' } as Member,
    Activity: { id: activityId, name: `Activity ${activityId}`, isPeriodic: true } as never,
  };
}

function statistics(): Statistics {
  return {
    checkins: [checkin(1, 3), checkin(2, 3), checkin(3, 1, new Date(Date.now() - 60_000))],
    members: 50,
    activities: 20,
    visitsToday: 3,
    inRoom: 2,
    overdueLoans: { count: 4, oldestDaysLate: 23 },
    cardsToPrint: 12,
    profilesToComplete: 37,
    todayActivities: [
      activity(1, 'ended', '08:00:00', '10:00:00', 1),
      activity(2, 'ended', '10:00:00', '13:30:00', 0),
      activity(3, 'now', '14:00:00', '16:00:00', 2),
      activity(4, 'next', '16:30:00', '18:00:00', 0),
      activity(5, 'later', '17:00:00', '18:00:00', 0),
      activity(6, 'later', '17:30:00', '19:00:00', 0),
    ],
  };
}

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;
  let permissions: Record<string, boolean>;
  let data: Statistics;
  let checkins$: Subject<Checkin>;
  let getStatistic: jasmine.Spy;

  async function create() {
    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        ...unitTestProviders,
        { provide: DashboardService, useValue: { getStatistic } },
        {
          provide: SseService,
          useValue: {
            connectToCheckins: () => checkins$.asObservable(),
            disconnect: jasmine.createSpy('disconnect'),
          },
        },
        { provide: AuthService, useValue: { can: (key: string) => permissions[key] ?? true } },
        { provide: AppComponent, useValue: { showToast: jasmine.createSpy('showToast') } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const el = () => fixture.nativeElement as HTMLElement;
  const text = (selector: string) =>
    Array.from(el().querySelectorAll(selector)).map(node =>
      node.textContent?.replace(/\s+/g, ' ').trim(),
    );

  beforeEach(() => {
    permissions = {};
    data = statistics();
    checkins$ = new Subject<Checkin>();
    getStatistic = jasmine
      .createSpy('getStatistic')
      .and.callFake(() => of({ success: true, message: '', data }));
  });

  it('shows the date as title and the summary line', async () => {
    await create();
    expect(el().querySelector('h1')?.textContent?.trim()).toBe(component.todayLabel);
    expect(component.todayLabel.length).toBeGreaterThan(0);
    // The translations are not loaded in unit tests: the keys show.
    expect(text('.home-summary > span')).toEqual([
      'home.summary.inRoom.other home.summary.inRoomNow',
      'home.summary.visits.other',
      'home.summary.activities.other',
    ]);
    expect(component.membersInRoom).toBe(2);
  });

  it('writes the date of the title with the names of the translation files', async () => {
    jasmine.clock().install();
    jasmine.clock().mockDate(new Date(2026, 11, 10, 14, 30));
    try {
      await create();
      const translate = TestBed.inject(TranslateService);
      translate.setTranslation('mg', {
        days: { thursday: 'Alakamisy' },
        home: {
          date: '{{weekday}} {{day}} {{month}}',
          months: Array(11).fill('').concat('Desambra'),
        },
      });
      translate.use('mg');
      fixture.detectChanges();
      expect(component.todayLabel).toBe('Alakamisy 10 Desambra');
      expect(component.today).toBe('2026-12-10');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('shows the three attention cards with their counts and links', async () => {
    await create();
    const cards = Array.from(el().querySelectorAll<HTMLAnchorElement>('a.home-todo'));
    expect(cards.map(card => card.querySelector('.home-todo-count')?.textContent?.trim())).toEqual([
      '4',
      '12',
      '37',
    ]);
    expect(cards.map(card => card.getAttribute('href'))).toEqual([
      '/book?status=overdue',
      '/members?tab=print',
      '/members?tab=complete',
    ]);
    expect(cards[0].querySelector('.home-todo-count--alert')).not.toBeNull();
    expect(el().querySelector('svg[role="img"]')?.getAttribute('aria-label')).toBe(
      'home.attention',
    );
  });

  it('hides each card, block and button the role cannot use', async () => {
    permissions = {
      'books.view': false,
      'members.cards': false,
      'activities.view': false,
      'members.create': false,
    };
    await create();
    expect(text('a.home-todo .home-todo-title')).toEqual(['home.complete.title']);
    expect(el().querySelector('.home-activities')).toBeNull();
    expect(text('.home-hero-actions button')).toEqual(['home.newLoan']);
    expect(el().querySelector('app-table-checkins')).not.toBeNull();
  });

  it('hides the attention row and the room table with no permission', async () => {
    permissions = {
      'books.view': false,
      'members.view': false,
      'checkins.view': false,
      'members.create': false,
      'books.create': false,
    };
    await create();
    expect(el().querySelector('.home-attention')).toBeNull();
    expect(el().querySelector('app-table-checkins')).toBeNull();
    expect(el().querySelector('.home-hero-actions')).toBeNull();
    expect(text('.home-summary > span')).toEqual(['home.summary.activities.other']);
  });

  it('groups the ended and the later activities, and Show / Hide expand them in place', async () => {
    await create();
    const lines = () =>
      Array.from(el().querySelectorAll<HTMLElement>('.home-activity-line')).map(
        line => line.dataset['group'] ?? line.dataset['status'],
      );
    expect(lines()).toEqual(['ended', 'now', 'next', 'later']);

    const groupButton = (group: string) =>
      el().querySelector<HTMLButtonElement>(`[data-group="${group}"] button`)!;
    groupButton('ended').click();
    fixture.detectChanges();
    expect(lines()).toEqual(['ended', 'ended', 'ended', 'now', 'next', 'later']);
    expect(groupButton('ended').getAttribute('aria-expanded')).toBe('true');
    expect(groupButton('ended').textContent?.trim()).toBe('home.activities.hide');

    groupButton('ended').click();
    fixture.detectChanges();
    expect(lines()).toEqual(['ended', 'now', 'next', 'later']);
  });

  it('"Show all" expands the two groups and then hides itself', async () => {
    await create();
    const showAll = () =>
      el().querySelector<HTMLButtonElement>('.home-section-heading .home-link-button');
    showAll()!.click();
    fixture.detectChanges();
    expect(el().querySelectorAll('.home-activity-line').length).toBe(8);
    expect(showAll()).toBeNull();
  });

  it('opens activity and member names in a new tab, and hides a zero check-in count', async () => {
    await create();
    const link = el().querySelector<HTMLAnchorElement>('[data-status="now"] a')!;
    expect(link.getAttribute('target')).toBe('_blank');
    expect(link.getAttribute('rel')).toBe('noopener');
    expect(link.getAttribute('href')).toBe('/activity?search=Activity%203');
    expect(el().querySelector('[data-status="now"] .home-activity-count')).not.toBeNull();
    expect(el().querySelector('[data-status="next"] .home-activity-count')).toBeNull();

    const memberLink = el().querySelector<HTMLAnchorElement>(
      'app-table-checkins a.acm-member-link',
    )!;
    expect(memberLink.getAttribute('target')).toBe('_blank');
    expect(memberLink.getAttribute('href')).toMatch(/^\/profil\/\d+$/);
    expect(el().querySelector('.home-section-link')?.getAttribute('href')).toBe(
      `/checkin-history?date=${component.today}`,
    );
  });

  it('shows the empty state with no activity today', async () => {
    data.todayActivities = [];
    await create();
    expect(text('.home-activities-empty')).toEqual(['home.activities.empty']);
    expect(el().querySelector('.home-section-heading .home-link-button')).toBeNull();
  });

  it('adds a live check-in to the table, the visits and its activity', async () => {
    await create();
    checkins$.next(checkin(9, 4));
    fixture.detectChanges();
    expect(component.statistics.checkins.length).toBe(4);
    expect(component.statistics.visitsToday).toBe(4);
    expect(component.statistics.todayActivities.find(a => a.id === 4)?.checkinCount).toBe(1);
    expect(el().querySelector('[data-status="next"] .home-activity-count')).not.toBeNull();

    // The same check-in twice is counted once.
    checkins$.next(checkin(9, 4));
    expect(component.statistics.visitsToday).toBe(4);
  });

  it('reloads the data after a member or a loan is added', async () => {
    await create();
    expect(getStatistic).toHaveBeenCalledTimes(1);
    component.openAddMember();
    component.onMemberAdded(true);
    component.openAddLoan();
    component.onLoanAdded();
    expect(getStatistic).toHaveBeenCalledTimes(3);
    expect(component.showAddMember).toBeFalse();
    expect(component.showAddLoan).toBeFalse();
  });
});
