import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CheckinHistoryComponent } from './checkin-history.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { ActivatedRoute, convertToParamMap } from '@angular/router';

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
});
