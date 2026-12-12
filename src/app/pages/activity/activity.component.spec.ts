import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';

import { ActivityComponent } from './activity.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { AppComponent } from '@/app/app.component';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { ActivityService } from '@/app/services/activity.service';
import { of } from 'rxjs';
import { Router } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';

describe('ActivityComponent', () => {
  let component: ActivityComponent;
  let fixture: ComponentFixture<ActivityComponent>;
  const route = { snapshot: { queryParamMap: convertToParamMap({}) } };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ActivityComponent],
      providers: [
        ...unitTestProviders,
        { provide: AppComponent, useValue: { showToast: jasmine.createSpy('showToast') } },
        { provide: ActivatedRoute, useValue: route },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ActivityComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('filters the list on ?search= (activity links of the home page)', () => {
    const getAll = spyOn(TestBed.inject(ActivityService), 'getAllActivity').and.returnValue(
      of({ success: true, message: '', data: [] }),
    );
    route.snapshot.queryParamMap = convertToParamMap({ search: 'Coding Club' });
    const filtered = TestBed.createComponent(ActivityComponent);
    filtered.detectChanges();
    expect(filtered.componentInstance.searchWord).toBe('Coding Club');
    expect(getAll.calls.mostRecent().args[2]).toBe('Coding Club');
    route.snapshot.queryParamMap = convertToParamMap({});
  });

  function renderSummary(total: number): HTMLElement {
    component.isLoading = false;
    component.loadError = false;
    component.activity = [];
    component.totalActivities = total;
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
    component.searchWord = 'Robotics';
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

  describe('filters', () => {
    let getAll: jasmine.Spy;
    let navigate: jasmine.Spy;

    beforeEach(() => {
      getAll = spyOn(TestBed.inject(ActivityService), 'getAllActivity').and.returnValue(
        of({ success: true, message: '', data: [] }),
      );
      navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    });

    const lastFilters = () => getAll.calls.mostRecent().args[5];

    it('sends each select to the API and goes back to the first page', () => {
      component.currentPage = 3;
      component.statusFilter = 'inactive';
      component.typeFilter = 'oneOff';
      component.dayFilter = 'monday';
      component.periodFilter = 'upcoming';
      component.applyFilters();
      expect(component.currentPage).toBe(1);
      expect(getAll.calls.mostRecent().args[0]).toBe(0);
      expect(lastFilters()).toEqual({
        isActive: false,
        isPeriodic: false,
        dayOfWeek: 'monday',
        period: 'upcoming',
      });
    });

    it('sends no filter when every select is on all', () => {
      component.applyFilters();
      expect(lastFilters()).toEqual({});
      expect(component.hasActiveFilters).toBeFalse();
    });

    it('writes the filters in the URL without a new history entry', () => {
      component.statusFilter = 'active';
      component.dayFilter = 'friday';
      component.applyFilters();
      const [url, extras] = navigate.calls.mostRecent().args;
      expect(url.toString()).toBe('/?status=active&day=friday');
      expect(extras).toEqual({ replaceUrl: true });
    });

    it('reads the filters from the URL and ignores unknown values', () => {
      route.snapshot.queryParamMap = convertToParamMap({
        status: 'inactive',
        type: 'periodic',
        day: 'sunday',
        period: 'ended',
      });
      const filtered = TestBed.createComponent(ActivityComponent);
      filtered.detectChanges();
      const page = filtered.componentInstance;
      expect(page.statusFilter).toBe('inactive');
      expect(page.typeFilter).toBe('periodic');
      expect(page.dayFilter).toBe('all');
      expect(page.periodFilter).toBe('ended');
      expect(lastFilters()).toEqual({ isActive: false, isPeriodic: true, period: 'ended' });
      route.snapshot.queryParamMap = convertToParamMap({});
    });

    it('Clear filters resets the search and every select and loads the list once', fakeAsync(() => {
      component.searchWord = 'Robotics';
      component.statusFilter = 'inactive';
      component.periodFilter = 'current';
      component.currentPage = 2;
      expect(component.hasActiveFilters).toBeTrue();
      getAll.calls.reset();
      component.clearFilters();
      tick(600);
      expect(component.searchWord).toBe('');
      expect(component.statusFilter).toBe('all');
      expect(component.periodFilter).toBe('all');
      expect(component.currentPage).toBe(1);
      expect(component.hasActiveFilters).toBeFalse();
      expect(getAll).toHaveBeenCalledTimes(1);
      expect(getAll.calls.mostRecent().args[2]).toBe('');
      expect(lastFilters()).toEqual({});
    }));

    it('shows Clear filters and the no-match message when only a select filters', () => {
      component.dayFilter = 'saturday';
      component.isLoading = false;
      component.loadError = false;
      component.activity = [];
      component.totalActivities = 0;
      fixture.detectChanges();
      const summary = fixture.nativeElement.querySelector('.acm-filter-summary');
      expect(summary.querySelector('button')?.textContent).toContain('ux.clearFilters');
      expect(fixture.nativeElement.textContent).toContain('ux.noMatches');
    });

    it('translates the All option of each select as well as the others', () => {
      const translate = TestBed.inject(TranslateService);
      translate.setTranslation('en', {
        activityFilters: { allStatuses: 'All statuses', allDays: 'Any day' },
        activityStatus: { active: 'Active' },
        days: { monday: 'Monday' },
      });
      translate.use('en');
      fixture.detectChanges();
      const options = (id: string) =>
        Array.from(
          (fixture.nativeElement.querySelector(`#${id}`) as HTMLSelectElement).options,
        ).map(option => option.textContent?.trim());
      expect(options('activity-status-filter').slice(0, 2)).toEqual(['All statuses', 'Active']);
      expect(options('activity-day-filter')[0]).toBe('Any day');
      expect(options('activity-day-filter')[2]).toBe('Monday');
    });

    it('renders the four selects with their options', () => {
      const selects = fixture.nativeElement.querySelectorAll('.acm-activity-filters select');
      expect(selects.length).toBe(4);
      const counts = Array.from(selects as NodeListOf<HTMLSelectElement>).map(
        select => select.options.length,
      );
      expect(counts).toEqual([3, 3, 8, 4]);
    });
  });

  it('has every activity filter label in English, French and Malagasy', async () => {
    const files = await Promise.all(
      ['en', 'fr', 'mg'].map(lang =>
        fetch(`/assets/i18n/${lang}.json`).then(response => response.json()),
      ),
    );
    const keys = files.map(file => Object.keys(file.activityFilters ?? {}).sort());
    expect(keys[0].length).toBeGreaterThan(0);
    expect(keys[1]).toEqual(keys[0]);
    expect(keys[2]).toEqual(keys[0]);
    for (const file of files) {
      for (const day of ['everyday', 'monday', 'saturday']) expect(file.days[day]).toBeTruthy();
      expect(file.activityStatus.active).toBeTruthy();
      expect(file.activityStatus.inactive).toBeTruthy();
    }
  });
});
