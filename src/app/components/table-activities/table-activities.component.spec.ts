import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { TableActivitiesComponent } from './table-activities.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { Activity } from '@/app/interfaces/activity';
import { ActivityService } from '@/app/services/activity.service';
import { AuthService } from '@/app/services/auth.service';
import { ToastService } from '@/app/services/toast.service';

describe('TableActivitiesComponent', () => {
  let component: TableActivitiesComponent;
  let fixture: ComponentFixture<TableActivitiesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TableActivitiesComponent],
      providers: unitTestProviders,
    }).compileComponents();

    fixture = TestBed.createComponent(TableActivitiesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('active and inactive activities (#204)', () => {
    const activity = (id: number, isActive: boolean): Activity => ({
      id,
      name: `A${id}`,
      isPeriodic: true,
      dayOfWeek: 'everyday',
      startTime: '08:00:00',
      endTime: '18:00:00',
      isActive,
    });
    const element = () => fixture.nativeElement as HTMLElement;
    const rows = () => Array.from(element().querySelectorAll('tbody tr')) as HTMLElement[];
    const button = (row: HTMLElement, label: string) =>
      Array.from(row.querySelectorAll('button')).find(b => b.textContent?.trim() === label) as
        | HTMLButtonElement
        | undefined;

    function show(data: Activity[], permissions: string[]) {
      spyOn(TestBed.inject(AuthService), 'can').and.callFake((feature: string) =>
        permissions.includes(feature),
      );
      fixture.componentRef.setInput('data', data);
      fixture.detectChanges();
    }

    it('shows the status of each activity and greys out the inactive ones', () => {
      show([activity(1, true), activity(2, false)], []);
      const [active, inactive] = rows();

      expect(active.querySelector('.acm-activity-status')?.textContent?.trim()).toBe(
        'activityStatus.active',
      );
      expect(active.classList).not.toContain('acm-activity-row--inactive');
      expect(inactive.querySelector('.acm-activity-status')?.textContent?.trim()).toBe(
        'activityStatus.inactive',
      );
      expect(inactive.classList).toContain('acm-activity-row--inactive');
      expect(inactive.getAttribute('data-active')).toBe('false');
    });

    it('shows the status pill right below the name, without a status column (#226)', () => {
      show([activity(1, true)], []);
      const [row] = rows();
      const name = row.querySelector('th .acm-activity-name');

      expect(name?.children[0].textContent?.trim()).toBe('A1');
      expect(name?.children[1].classList).toContain('acm-activity-status');
      expect(row.querySelectorAll('td .acm-activity-status').length).toBe(0);
      const headers = Array.from(
        (fixture.nativeElement as HTMLElement).querySelectorAll('thead th'),
      ).map(th => th.textContent?.trim());
      expect(headers).not.toContain('activityStatus.column');
    });

    it('treats an activity without a status as active', () => {
      const { isActive: _isActive, ...withoutStatus } = activity(1, true);
      show([withoutStatus as Activity], []);
      expect(rows()[0].classList).not.toContain('acm-activity-row--inactive');
    });

    it('offers Activate / Deactivate only with activities.update', () => {
      show([activity(1, true), activity(2, false)], ['activities.update']);
      const [active, inactive] = rows();
      expect(button(active, 'activityStatus.deactivate')).toBeDefined();
      expect(button(inactive, 'activityStatus.activate')).toBeDefined();
    });

    it('hides Activate / Deactivate without activities.update', () => {
      show([activity(1, true), activity(2, false)], ['activities.delete']);
      for (const row of rows()) {
        expect(button(row, 'activityStatus.deactivate')).toBeUndefined();
        expect(button(row, 'activityStatus.activate')).toBeUndefined();
      }
    });

    it('deactivates an activity and shows it as inactive', () => {
      const service = TestBed.inject(ActivityService);
      const toggle = spyOn(service, 'setActivityActive').and.returnValue(
        of({ success: true, message: '', data: activity(1, false) }),
      );
      const toast = spyOn(TestBed.inject(ToastService), 'showToast');
      const changed = jasmine.createSpy('activityStatusChanged');
      component.activityStatusChanged.subscribe(changed);
      show([activity(1, true)], ['activities.update']);

      button(rows()[0], 'activityStatus.deactivate')!.click();
      fixture.detectChanges();

      expect(toggle).toHaveBeenCalledOnceWith(1, false);
      expect(rows()[0].classList).toContain('acm-activity-row--inactive');
      expect(button(rows()[0], 'activityStatus.activate')).toBeDefined();
      expect(toast).toHaveBeenCalledWith('activityStatus.deactivated');
      expect(changed).toHaveBeenCalledTimes(1);
      expect(component.togglingId).toBeNull();
    });

    it('activates an inactive activity', () => {
      const toggle = spyOn(TestBed.inject(ActivityService), 'setActivityActive').and.returnValue(
        of({ success: true, message: '', data: activity(2, true) }),
      );
      show([activity(2, false)], ['activities.update']);

      button(rows()[0], 'activityStatus.activate')!.click();
      fixture.detectChanges();

      expect(toggle).toHaveBeenCalledOnceWith(2, true);
      expect(rows()[0].classList).not.toContain('acm-activity-row--inactive');
    });

    it('keeps the status and shows the message of the API when it refuses', () => {
      spyOn(TestBed.inject(ActivityService), 'setActivityActive').and.returnValue(
        throwError(() => ({ error: { message: 'Forbidden' } })),
      );
      const toast = spyOn(TestBed.inject(ToastService), 'showToast');
      show([activity(1, true)], ['activities.update']);

      button(rows()[0], 'activityStatus.deactivate')!.click();
      fixture.detectChanges();

      expect(toast).toHaveBeenCalledWith('Forbidden');
      expect(rows()[0].classList).not.toContain('acm-activity-row--inactive');
      expect(component.togglingId).toBeNull();
    });

    it('suggests deactivating in the delete confirmation, and deactivates from it', () => {
      const toggle = spyOn(TestBed.inject(ActivityService), 'setActivityActive').and.returnValue(
        of({ success: true, message: '', data: activity(1, false) }),
      );
      const remove = spyOn(TestBed.inject(ActivityService), 'deleteActivity');
      show([activity(1, true)], ['activities.update', 'activities.delete']);

      button(rows()[0], 'buttons.delete')!.click();
      fixture.detectChanges();
      expect(
        element().querySelector('[data-testid="delete-activity-hint"]')?.textContent,
      ).toContain('activityStatus.deleteHint');
      const instead = Array.from(element().querySelectorAll('button')).find(
        b => b.textContent?.trim() === 'activityStatus.deactivateInstead',
      )!;
      instead.click();
      fixture.detectChanges();

      expect(toggle).toHaveBeenCalledOnceWith(1, false);
      expect(remove).not.toHaveBeenCalled();
      expect(component.showDeleteModal).toBeFalse();
      expect(rows()[0].classList).toContain('acm-activity-row--inactive');
    });

    it('does not offer to deactivate an inactive activity in the delete confirmation', () => {
      show([activity(2, false)], ['activities.update', 'activities.delete']);
      button(rows()[0], 'buttons.delete')!.click();
      fixture.detectChanges();

      expect(element().querySelector('[data-testid="delete-activity-hint"]')).not.toBeNull();
      const instead = Array.from(element().querySelectorAll('button')).find(
        b => b.textContent?.trim() === 'activityStatus.deactivateInstead',
      );
      expect(instead).toBeUndefined();
    });
  });

  it('marks the activities that accept visitors (#138)', () => {
    const activity = (id: number, acceptsVisitors: boolean): Activity => ({
      id,
      name: `A${id}`,
      isPeriodic: true,
      dayOfWeek: 'everyday',
      startTime: '08:00:00',
      endTime: '18:00:00',
      isActive: true,
      acceptsVisitors,
    });
    fixture.componentRef.setInput('data', [activity(1, true), activity(2, false)]);
    fixture.detectChanges();
    const rows = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tbody tr'));
    const mark = (row: Element) => row.querySelector('[data-testid="activity-visitors-mark"]');
    expect(mark(rows[0])?.textContent?.trim()).toBe('visitors.mark');
    expect(mark(rows[1])).toBeNull();
  });
});
