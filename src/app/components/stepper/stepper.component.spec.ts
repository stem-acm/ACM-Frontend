import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ACTIVITY_LIMIT, sortRecurringActivities, StepperComponent } from './stepper.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { Activity } from '@/app/interfaces/activity';
import { CheckinService } from '@/app/services/checkin.service';
import { ActivityService } from '@/app/services/activity.service';
import { NEVER, of } from 'rxjs';

describe('Stepper', () => {
  let component: StepperComponent;
  let fixture: ComponentFixture<StepperComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StepperComponent],
      providers: unitTestProviders,
    }).compileComponents();

    fixture = TestBed.createComponent(StepperComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('goes back from the badge scan to the leaving time (#185)', () => {
    component.loading = false;
    component.currentStep = 3;
    fixture.detectChanges();

    const back: HTMLButtonElement | null = fixture.nativeElement.querySelector(
      '.scanner-step .nav-button.back',
    );
    expect(back).not.toBeNull();
    back!.click();
    fixture.detectChanges();

    expect(component.currentStep).toBe(2);
  });

  describe('activities of the day (#146)', () => {
    const periodic = (id: number, dayOfWeek: string) =>
      ({ id, name: `A${id}`, isPeriodic: true, dayOfWeek }) as unknown as Activity;
    const dated = (id: number, startDate: string, endDate: string) =>
      ({ id, name: `D${id}`, isPeriodic: false, startDate, endDate }) as unknown as Activity;
    // Wednesday 2026-11-18 21:37 in Mahajanga is Thursday 2026-11-19 08:37 in Kiritimati.
    const now = new Date('2026-11-18T18:37:00Z');
    const list = [
      periodic(1, 'wednesday'),
      periodic(2, 'thursday'),
      dated(3, '2026-11-18', '2026-11-18'),
      dated(4, '2026-11-19', '2026-11-20'),
    ];

    it('uses the day and the date in the time zone of the app', () => {
      fixture.componentRef.setInput('timeZone', 'Pacific/Kiritimati');
      expect(component.filterActivitiesByCurrentDay(list, now).map(a => a.id)).toEqual([2, 4]);
      fixture.componentRef.setInput('timeZone', 'Indian/Antananarivo');
      expect(component.filterActivitiesByCurrentDay(list, now).map(a => a.id)).toEqual([1, 3]);
    });

    it('chooses the activities again when the time zone changes', () => {
      fixture.componentRef.setInput('timeZone', 'Indian/Antananarivo');
      fixture.detectChanges();
      const spy = spyOn(component, 'getActivities');
      fixture.componentRef.setInput('timeZone', 'Pacific/Kiritimati');
      fixture.detectChanges();
      expect(spy).toHaveBeenCalled();
    });
  });
  describe('groups of activities (#207)', () => {
    const now = new Date('2026-12-09T09:00:00Z');
    const daysAgo = (days: number) =>
      new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString() as unknown as Date;
    const everyday = (id: number, days: number, checkinCount?: number) =>
      ({
        id,
        name: `E${id}`,
        isPeriodic: true,
        dayOfWeek: 'everyday',
        createdAt: daysAgo(days),
        checkinCount,
      }) as unknown as Activity;

    it('puts the new activities first, newest first, then the most check-ins first', () => {
      const list = [
        everyday(1, 30, 10),
        everyday(2, 3, 0),
        everyday(3, 20, 300),
        everyday(4, 0, 2),
        everyday(5, 8, 300),
        everyday(6, 40),
      ];
      // 4 and 2 are new. 5 and 3 have the same number of check-ins: 5 is newer.
      expect(sortRecurringActivities(list, now).map(a => a.id)).toEqual([4, 2, 5, 3, 1, 6]);
      expect(list.map(a => a.id)).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('counts an activity as new until 7 days after its creation', () => {
      const list = [everyday(1, 7.01, 500), everyday(2, 6.99, 0)];
      expect(sortRecurringActivities(list, now).map(a => a.id)).toEqual([2, 1]);
    });

    it('gets 50 activities and shows a group for today and a group for every day', () => {
      const today = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase();
      const service = TestBed.inject(ActivityService);
      const spy = spyOn(service, 'getAllActivity').and.returnValue(
        of({
          success: true,
          message: '',
          data: [
            everyday(1, 30, 5),
            { id: 2, name: 'Day', isPeriodic: true, dayOfWeek: today } as unknown as Activity,
            everyday(3, 30, 9),
          ],
        }),
      );
      component.getActivities();
      fixture.detectChanges();

      expect(spy).toHaveBeenCalledWith(0, ACTIVITY_LIMIT);
      expect(ACTIVITY_LIMIT).toBe(50);
      const names = (testId: string) =>
        Array.from(
          fixture.nativeElement.querySelectorAll(
            `[data-testid="${testId}"] .activity-tile-name-text`,
          ) as NodeListOf<HTMLElement>,
        ).map(element => element.textContent?.trim());
      expect(names('today-activities')).toEqual(['Day']);
      expect(names('recurring-activities')).toEqual(['E3', 'E1']);
    });

    it('hides a group that has no activity', () => {
      spyOn(TestBed.inject(ActivityService), 'getAllActivity').and.returnValue(
        of({ success: true, message: '', data: [everyday(1, 30, 5)] }),
      );
      component.getActivities();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('[data-testid="today-activities"]')).toBeNull();
      expect(
        fixture.nativeElement.querySelector('[data-testid="recurring-activities"]'),
      ).not.toBeNull();
    });
  });

  for (const end of ['12:00', '18:00', '16:00']) {
    const hour = Number(end.slice(0, 2));

    it(`allows only minute 00 at the end hour of a slot ending ${end}`, () => {
      fixture.componentRef.setInput('slot', { start: '08:00', end });
      component.currentHour = 8;
      component.currentTime = 0;
      component.selectedTime.minute = 15;
      component.selectHour(hour);
      expect(component.availableMinutes).toEqual([0]);
      expect(component.selectedTime.minute).toBe(0);
      component.selectMinute(15);
      expect(component.selectedTime.minute).toBe(0);
      component.selectHour(hour - 1);
      expect(component.availableMinutes).toEqual(component.minutes);
    });

    it(`coerces the initial time at the end of a slot ending ${end}`, () => {
      fixture.componentRef.setInput('slot', { start: '08:00', end });
      component.currentHour = hour;
      component.currentTime = 10;
      component.setTimeInput();
      expect(component.selectedTime).toEqual({ hour, minute: 0 });
    });
  }

  it('stops the minutes at the end of a slot that ends at half past', () => {
    fixture.componentRef.setInput('slot', { start: '09:00', end: '16:30' });
    component.currentHour = 8;
    component.currentTime = 0;
    component.selectedTime.minute = 45;
    component.selectHour(16);
    expect(component.availableMinutes).toEqual([0, 5, 10, 15, 20, 25, 30]);
    expect(component.selectedTime.minute).toBe(30);
    component.selectMinute(45);
    expect(component.selectedTime.minute).toBe(30);
  });

  it('offers the hours from now to the end of the slot', () => {
    fixture.componentRef.setInput('slot', { start: '08:00', end: '12:00' });
    component.currentHour = 9;
    component.currentTime = 0;
    component.setTimeInput();
    expect(component.hours).toEqual([9, 10, 11, 12]);
  });

  it('offers every hour until 23 and every minute without a slot', () => {
    fixture.componentRef.setInput('slot', null);
    component.currentHour = 20;
    component.currentTime = 0;
    component.setTimeInput();
    expect(component.hours).toEqual([20, 21, 22, 23]);
    component.selectHour(23);
    expect(component.availableMinutes).toEqual(component.minutes);
  });

  it('computes the hours again when the slot changes', () => {
    component.currentHour = 9;
    component.currentTime = 0;
    fixture.componentRef.setInput('slot', { start: '08:00', end: '12:00' });
    fixture.detectChanges();
    expect(component.hours).toEqual([9, 10, 11, 12]);
    fixture.componentRef.setInput('slot', { start: '08:00', end: '10:30' });
    fixture.detectChanges();
    expect(component.hours).toEqual([9, 10]);
  });

  describe('in the time zone of the app', () => {
    afterEach(() => jasmine.clock().uninstall());

    function at(iso: string) {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(iso));
    }

    it('takes the current hour from the zone, not from the device clock', () => {
      // 06:20 UTC is 09:20 in Mahajanga.
      at('2026-11-10T06:20:00Z');
      fixture.componentRef.setInput('slot', { start: '08:00', end: '12:00' });
      fixture.componentRef.setInput('timeZone', 'Indian/Antananarivo');
      fixture.detectChanges();
      expect(component.currentHour).toBe(9);
      expect(component.currentTime).toBe(20);
      expect(component.hours).toEqual([9, 10, 11, 12]);
      expect(component.selectedTime).toEqual({ hour: 12, minute: 0 });

      fixture.componentRef.setInput('timeZone', 'UTC');
      fixture.detectChanges();
      expect(component.currentHour).toBe(6);
      expect(component.hours).toEqual([6, 7, 8, 9, 10, 11, 12]);
    });

    it('sends the leaving time as the instant of that time in the zone', () => {
      at('2026-11-10T06:20:00Z');
      fixture.componentRef.setInput('timeZone', 'Indian/Antananarivo');
      fixture.detectChanges();
      component.selectedTime = { hour: 11, minute: 30 };
      expect(component.leavingTime().toISOString()).toBe('2026-11-10T08:30:00.000Z');

      fixture.componentRef.setInput('timeZone', 'UTC');
      fixture.detectChanges();
      component.selectedTime = { hour: 11, minute: 30 };
      expect(component.leavingTime().toISOString()).toBe('2026-11-10T11:30:00.000Z');
    });

    it('puts the leaving time in the check-in it sends', () => {
      at('2026-11-10T06:20:00Z');
      fixture.componentRef.setInput('timeZone', 'Indian/Antananarivo');
      fixture.detectChanges();
      const service = TestBed.inject(CheckinService);
      const create = spyOn(service, 'createCheckin').and.returnValue(NEVER);
      component.selectedActivities = [{ id: 4 } as Activity];
      component.selectedTime = { hour: 17, minute: 45 };
      component.badgeScanned(JSON.stringify({ registrationNumber: 12, signature: 'sig' }));
      expect(create).toHaveBeenCalledTimes(1);
      const payload = create.calls.mostRecent().args[0] as unknown as Record<string, Date>;
      expect(payload['checkOutTime'].toISOString()).toBe('2026-11-10T14:45:00.000Z');
      expect(payload['checkInTime'].toISOString()).toBe('2026-11-10T06:20:00.000Z');
    });
  });

  describe('leaving time is after now (#171)', () => {
    afterEach(() => jasmine.clock().uninstall());

    function at(iso: string) {
      jasmine.clock().install();
      jasmine.clock().mockDate(new Date(iso));
    }

    // Mahajanga is UTC+3: 11:36 UTC is 14:36 there.
    function mount(iso: string, slot: { start: string; end: string } | null = null) {
      at(iso);
      fixture.componentRef.setInput('slot', slot);
      fixture.componentRef.setInput('timeZone', 'Indian/Antananarivo');
      fixture.detectChanges();
    }

    const sig = JSON.stringify({ registrationNumber: 12, signature: 'sig' });

    it('proposes the time again when the activity is chosen later', () => {
      mount('2026-11-10T11:36:00Z');
      expect(component.selectedTime).toEqual({ hour: 14, minute: 45 });
      jasmine.clock().mockDate(new Date('2026-11-10T11:49:00Z'));
      component.selectedActivities = [{ id: 1 } as Activity];
      component.nextStep();
      expect(component.currentStep).toBe(2);
      expect(component.selectedTime).toEqual({ hour: 14, minute: 55 });
      expect(component.hours?.[0]).toBe(14);
    });

    it('offers the hours from the time now on step 2', () => {
      mount('2026-11-10T11:36:00Z');
      jasmine.clock().mockDate(new Date('2026-11-10T13:10:00Z'));
      component.selectedActivities = [{ id: 1 } as Activity];
      component.nextStep();
      expect(component.hours?.[0]).toBe(16);
    });

    it('offers no minute before now in the current hour', () => {
      fixture.componentRef.setInput('slot', { start: '08:00', end: '18:00' });
      component.currentHour = 14;
      component.currentTime = 49;
      component.selectedTime = { hour: 14, minute: 55 };
      expect(component.availableMinutes).toEqual([50, 55]);
      component.currentTime = 50;
      expect(component.availableMinutes).toEqual([55]);
      component.selectHour(15);
      expect(component.availableMinutes).toEqual(component.minutes);
      component.currentTime = 49;
      component.selectHour(14);
      component.selectMinute(10);
      expect(component.selectedTime.minute).toBe(50);
    });

    it('starts at the next hour from hh:55', () => {
      fixture.componentRef.setInput('slot', { start: '08:00', end: '18:00' });
      component.currentHour = 14;
      component.currentTime = 56;
      component.setTimeInput();
      expect(component.hours?.[0]).toBe(15);
      expect(component.selectedTime).toEqual({ hour: 18, minute: 0 });
    });

    it('proposes 5 minutes from now without a slot', () => {
      fixture.componentRef.setInput('slot', null);
      component.currentHour = 14;
      component.currentTime = 36;
      component.setTimeInput();
      expect(component.selectedTime).toEqual({ hour: 14, minute: 45 });
    });

    it('stops the proposal at 23:55 without a slot', () => {
      fixture.componentRef.setInput('slot', null);
      component.currentHour = 23;
      component.currentTime = 41;
      component.setTimeInput();
      expect(component.selectedTime).toEqual({ hour: 23, minute: 50 });
      component.currentTime = 52;
      component.setTimeInput();
      expect(component.selectedTime).toEqual({ hour: 23, minute: 55 });
    });

    it('proposes the end of the slot', () => {
      fixture.componentRef.setInput('slot', { start: '09:00', end: '16:30' });
      component.currentHour = 16;
      component.currentTime = 27;
      component.setTimeInput();
      expect(component.selectedTime).toEqual({ hour: 16, minute: 30 });
      fixture.componentRef.setInput('slot', { start: '08:00', end: '18:00' });
      component.currentHour = 17;
      component.currentTime = 57;
      component.setTimeInput();
      expect(component.selectedTime).toEqual({ hour: 18, minute: 0 });
    });

    it('stays on step 2 and proposes a new time when the chosen time is past', () => {
      mount('2026-11-10T11:36:00Z');
      component.currentStep = 2;
      component.selectedTime = { hour: 14, minute: 45 };
      jasmine.clock().mockDate(new Date('2026-11-10T11:49:00Z'));
      component.nextStep();
      expect(component.currentStep).toBe(2);
      expect(component.selectedTime).toEqual({ hour: 14, minute: 55 });
      component.nextStep();
      expect(component.currentStep).toBe(3);
    });

    it('keeps a chosen time that is after now', () => {
      mount('2026-11-10T11:36:00Z');
      component.currentStep = 2;
      component.selectedTime = { hour: 17, minute: 30 };
      jasmine.clock().mockDate(new Date('2026-11-10T11:49:00Z'));
      component.nextStep();
      expect(component.currentStep).toBe(3);
      expect(component.selectedTime).toEqual({ hour: 17, minute: 30 });
    });

    it('never sends a leaving time before the check-in time', () => {
      mount('2026-11-10T11:36:00Z');
      const service = TestBed.inject(CheckinService);
      const create = spyOn(service, 'createCheckin').and.returnValue(NEVER);
      component.selectedActivities = [{ id: 4 } as Activity];
      component.selectedTime = { hour: 14, minute: 45 };
      jasmine.clock().mockDate(new Date('2026-11-10T11:49:00Z'));
      component.badgeScanned(sig);
      const payload = create.calls.mostRecent().args[0] as unknown as Record<string, Date>;
      expect(payload['checkOutTime'].toISOString()).toBe('2026-11-10T11:55:00.000Z');
      expect(payload['checkOutTime'].getTime()).toBeGreaterThan(payload['checkInTime'].getTime());
    });
  });

  describe('end of the half-day as the leaving time (#192)', () => {
    const day = [
      { start: '08:00', end: '10:00' },
      { start: '10:15', end: '12:00' },
      { start: '14:00', end: '16:00' },
      { start: '16:15', end: '18:00' },
    ];

    function checkInAt(hour: number, minute: number, slot: { start: string; end: string }) {
      fixture.componentRef.setInput('slot', slot);
      fixture.componentRef.setInput('daySlots', day);
      component.currentHour = hour;
      component.currentTime = minute;
      component.setTimeInput();
    }

    it('proposes the end of the last morning slot', () => {
      checkInAt(8, 40, day[0]);
      expect(component.selectedTime).toEqual({ hour: 12, minute: 0 });
      checkInAt(10, 30, day[1]);
      expect(component.selectedTime).toEqual({ hour: 12, minute: 0 });
    });

    it('proposes the end of the last afternoon slot', () => {
      checkInAt(14, 20, day[2]);
      expect(component.selectedTime).toEqual({ hour: 18, minute: 0 });
    });

    it('offers every time from now to the end of the half-day', () => {
      checkInAt(8, 40, day[0]);
      expect(component.hours).toEqual([8, 9, 10, 11, 12]);
      component.selectHour(12);
      expect(component.availableMinutes).toEqual([0]);
      component.selectHour(10);
      expect(component.availableMinutes).toEqual(component.minutes);
      component.selectHour(8);
      expect(component.availableMinutes).toEqual([45, 50, 55]);
    });

    it('proposes the end of the half-day again when the slots of the day change', () => {
      checkInAt(8, 40, day[0]);
      fixture.componentRef.setInput('daySlots', [day[0], { start: '10:15', end: '11:30' }]);
      fixture.detectChanges();
      expect(component.selectedTime).toEqual({ hour: 11, minute: 30 });
    });
  });
});
