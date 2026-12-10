import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ActivityComponent } from './activity.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { AppComponent } from '@/app/app.component';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { ActivityService } from '@/app/services/activity.service';
import { of } from 'rxjs';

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
    spyOn(component, 'clearSearch');
    clear?.click();
    expect(component.clearSearch).toHaveBeenCalled();
  });

  it('hides the count while loading', () => {
    renderSummary(40);
    component.isLoading = true;
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.acm-filter-summary').textContent).not.toContain(
      'ux.results',
    );
  });
});
