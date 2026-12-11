import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CheckinHistoryComponent } from './checkin-history.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { HttpTestingController } from '@angular/common/http/testing';
import { Checkin } from '@/app/interfaces/checkin';

describe('CheckinHistoryComponent', () => {
  let component: CheckinHistoryComponent;
  let fixture: ComponentFixture<CheckinHistoryComponent>;
  const route = { snapshot: { queryParamMap: convertToParamMap({}) } };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CheckinHistoryComponent],
      providers: [...unitTestProviders, { provide: ActivatedRoute, useValue: route }],
    }).compileComponents();

    fixture = TestBed.createComponent(CheckinHistoryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows one day for ?date= (link of the home page) and ignores a bad date', () => {
    route.snapshot.queryParamMap = convertToParamMap({ date: '2026-12-10' });
    const day = TestBed.createComponent(CheckinHistoryComponent);
    day.detectChanges();
    expect(day.componentInstance.startDate).toBe('2026-12-10');
    expect(day.componentInstance.endDate).toBe('2026-12-10');

    route.snapshot.queryParamMap = convertToParamMap({ date: 'today' });
    const bad = TestBed.createComponent(CheckinHistoryComponent);
    bad.detectChanges();
    expect(bad.componentInstance.startDate).toBe('');
    route.snapshot.queryParamMap = convertToParamMap({});
  });

  function renderSummary(total: number): HTMLElement {
    component.isLoading = false;
    component.loadError = false;
    component.totalCheckins = total;
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('.acm-filter-summary');
  }

  it('shows the result count below the search bar without Clear filters when no filter is active', () => {
    const summary = renderSummary(40);
    expect(summary.getAttribute('role')).toBe('status');
    expect(summary.textContent).toContain('ux.results');
    expect(summary.querySelector('button')).toBeNull();
  });

  it('shows the count and Clear filters when a filter is active (searchWord)', () => {
    component.searchWord = 'Ada';
    const summary = renderSummary(1);
    expect(summary.textContent).toContain('ux.oneResult');
    const clear = summary.querySelector('button');
    expect(clear?.textContent).toContain('ux.clearFilters');
    spyOn(component, 'clearFilters');
    clear?.click();
    expect(component.clearFilters).toHaveBeenCalled();
  });

  it('shows the count and Clear filters when a filter is active (selectedActivityId)', () => {
    component.selectedActivityId = 3;
    const summary = renderSummary(1);
    expect(summary.textContent).toContain('ux.oneResult');
    const clear = summary.querySelector('button');
    expect(clear?.textContent).toContain('ux.clearFilters');
    spyOn(component, 'clearFilters');
    clear?.click();
    expect(component.clearFilters).toHaveBeenCalled();
  });

  it('shows the count and Clear filters when a filter is active (startDate)', () => {
    component.startDate = '2026-12-01';
    const summary = renderSummary(1);
    expect(summary.textContent).toContain('ux.oneResult');
    const clear = summary.querySelector('button');
    expect(clear?.textContent).toContain('ux.clearFilters');
    spyOn(component, 'clearFilters');
    clear?.click();
    expect(component.clearFilters).toHaveBeenCalled();
  });

  it('hides the count while loading', () => {
    renderSummary(40);
    component.isLoading = true;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.acm-filter-summary').textContent).not.toContain(
      'ux.results',
    );
  });

  describe('members and visitors (#138)', () => {
    const checkins: Checkin[] = [
      {
        id: 1,
        registrationNumber: 1204,
        activityId: 2,
        checkInTime: new Date('2026-12-11T06:48:00Z'),
        Member: {
          registrationNumber: 1204,
          firstName: 'Andry',
          lastName: 'Rakoto',
        } as Checkin['Member'],
        Activity: { id: 2, name: 'Library' } as Checkin['Activity'],
      },
      {
        id: 2,
        registrationNumber: null,
        visitorBadgeId: 3,
        activityId: 4,
        checkInTime: new Date('2026-12-11T06:42:00Z'),
        Member: null,
        VisitorBadge: { id: 3, label: 'Visitor 03' },
        Activity: { id: 4, name: 'Open day: robotics' } as Checkin['Activity'],
      },
    ];
    const element = () => fixture.nativeElement as HTMLElement;
    const pills = () =>
      Array.from(
        element().querySelectorAll<HTMLButtonElement>('[data-testid="checkin-kind-filter"] button'),
      );

    beforeEach(() => {
      TestBed.inject(HttpTestingController)
        .match(request => request.url.includes('/checkins'))
        .forEach(request => request.flush({ success: true, message: '', data: checkins }));
      fixture.detectChanges();
    });

    it('offers All, Members and Visitors in a group of toggle buttons', () => {
      const group = element().querySelector('[data-testid="checkin-kind-filter"]')!;
      expect(group.getAttribute('role')).toBe('group');
      expect(group.getAttribute('aria-label')).toBe('visitors.history.groupLabel');
      expect(pills().map(pill => pill.textContent?.trim())).toEqual([
        'visitors.history.all',
        'visitors.history.members',
        'visitors.history.visitors',
      ]);
      expect(pills().map(pill => pill.getAttribute('aria-pressed'))).toEqual([
        'true',
        'false',
        'false',
      ]);
      expect(component.displayedCheckins.length).toBe(2);
    });

    it('asks the API for the visitors, or for the members, and clears the filter', () => {
      const http = TestBed.inject(HttpTestingController);
      const answer = (kind: string | null, data: Checkin[]) => {
        const request = http.expectOne(candidate => candidate.url.includes('/checkins'));
        expect(new URL(request.request.urlWithParams, 'http://x').searchParams.get('kind')).toBe(
          kind,
        );
        request.flush({ success: true, message: '', data });
        fixture.detectChanges();
      };

      pills()[2].click();
      answer('visitor', [checkins[1]]);
      expect(component.displayedCheckins.map(checkin => checkin.id)).toEqual([2]);
      expect(pills()[2].getAttribute('aria-pressed')).toBe('true');
      expect(component.hasActiveFilters).toBeTrue();
      // The list of the activities stays the one of the complete history.
      expect(component.activities.length).toBe(2);

      pills()[1].click();
      answer('member', [checkins[0]]);
      expect(component.displayedCheckins.map(checkin => checkin.id)).toEqual([1]);

      component.clearFilters();
      answer(null, checkins);
      expect(component.kind).toBe('all');
      expect(component.displayedCheckins.length).toBe(2);
      http.verify();
    });

    it('keeps the answer of the last kind when an older request answers late', () => {
      const http = TestBed.inject(HttpTestingController);
      pills()[2].click();
      const visitors = http.expectOne(candidate => candidate.url.includes('kind=visitor'));
      pills()[1].click();
      expect(visitors.cancelled).toBeTrue();
      http
        .expectOne(candidate => candidate.url.includes('kind=member'))
        .flush({ success: true, message: '', data: [checkins[0]] });
      expect(component.displayedCheckins.map(checkin => checkin.id)).toEqual([1]);
    });

    it('searches and sorts a visitor row by its label', () => {
      const searchFor = (word: string) => {
        component.searchWord = word;
        component.onDateRangeChange();
      };
      searchFor('visitor 03');
      expect(component.displayedCheckins.map(checkin => checkin.id)).toEqual([2]);
      searchFor('1204');
      expect(component.displayedCheckins.map(checkin => checkin.id)).toEqual([1]);
      searchFor('');
      component.sortByName();
      // "Rakoto Andry" before "Visitor 03".
      expect(component.displayedCheckins.map(checkin => checkin.id)).toEqual([1, 2]);
    });
  });
});
