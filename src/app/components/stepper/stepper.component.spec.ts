import { ComponentFixture, fakeAsync, TestBed, tick } from '@angular/core/testing';

import {
  ACTIVITIES_PER_PAGE,
  ACTIVITY_REFUSES_VISITORS_MESSAGE,
  checkinPayload,
  INACTIVE_ACTIVITY_MESSAGE,
  INACTIVE_VISITOR_BADGE_MESSAGE,
  parseQRData,
  StepperComponent,
  UNKNOWN_VISITOR_BADGE_MESSAGE,
} from './stepper.component';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { Activity } from '@/app/interfaces/activity';
import { CheckinService } from '@/app/services/checkin.service';
import { ToastService } from '@/app/services/toast.service';
import { HttpTestingController } from '@angular/common/http/testing';
import { ActivityService } from '@/app/services/activity.service';
import { ActivityEvent, SseService } from '@/app/services/sse.service';
import { NEVER, of, Subject, throwError } from 'rxjs';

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

  it('gets the activities again when the time zone changes (#146)', () => {
    fixture.componentRef.setInput('timeZone', 'Indian/Antananarivo');
    fixture.detectChanges();
    const spy = spyOn(component, 'getActivities');
    fixture.componentRef.setInput('timeZone', 'Pacific/Kiritimati');
    fixture.detectChanges();
    expect(spy).toHaveBeenCalled();
  });

  describe('pages of activities from the server (#207)', () => {
    const activity = (id: number) =>
      ({ id, name: `A${id}`, isPeriodic: true, dayOfWeek: 'everyday' }) as unknown as Activity;
    /** A server with `total` activities of today, A1 to A<total>, in its own order. */
    function serve(total: number) {
      const all = Array.from({ length: total }, (_, index) => activity(index + 1));
      return spyOn(TestBed.inject(ActivityService), 'getTodayActivities').and.callFake(
        (offset: number, limit: number) =>
          of({
            success: true,
            message: '',
            data: all.slice(offset, offset + limit),
            pagination: { offset, limit, total, hasMore: offset + limit < total },
          }),
      );
    }
    const element = () => fixture.nativeElement as HTMLElement;
    const tiles = (parent: Element) =>
      Array.from(parent.querySelectorAll('.activity-tile-name-text')).map(tile =>
        tile.textContent?.trim(),
      );

    it('requests 10 activities of today, and shows the grid of before for 10 or fewer', () => {
      const spy = serve(10);
      component.getActivities();
      fixture.detectChanges();

      expect(ACTIVITIES_PER_PAGE).toBe(10);
      expect(spy.calls.allArgs()).toEqual([[0, 10]]);
      expect(component.carousel).toBeFalse();
      expect(element().querySelector('[data-testid="activity-carousel"]')).toBeNull();
      expect(element().querySelector('[data-testid="carousel-nav"]')).toBeNull();
      const grid = element().querySelector('[data-testid="activity-grid"]')!;
      expect(tiles(grid)).toEqual(Array.from({ length: 10 }, (_, index) => `A${index + 1}`));
    });

    it('keeps the order of the server', () => {
      spyOn(TestBed.inject(ActivityService), 'getTodayActivities').and.returnValue(
        of({ success: true, message: '', data: [activity(3), activity(1), activity(2)] }),
      );
      component.getActivities();
      fixture.detectChanges();
      expect(tiles(element())).toEqual(['A3', 'A1', 'A2']);
    });

    it('shows a carousel when the server has more than 10, and requests the next page', () => {
      const spy = serve(23);
      component.getActivities();
      fixture.detectChanges();

      expect(component.carousel).toBeTrue();
      expect(element().querySelector('[data-testid="activity-grid"]')).toBeNull();
      // The first page, and the second one so that a swipe finds it ready. Not the third.
      expect(spy.calls.allArgs()).toEqual([
        [0, 10],
        [10, 10],
      ]);
      const pages = Array.from(element().querySelectorAll('.activity-page'));
      expect(pages.length).toBe(3);
      expect(tiles(pages[0]).length).toBe(10);
      expect(tiles(pages[1])[0]).toBe('A11');
      expect(tiles(pages[2])).toEqual([]);
      // The page that is not loaded has one grey tile for each of its 3 activities.
      expect(pages[2].querySelectorAll('.activity-tile-skeleton').length).toBe(3);
      expect(pages[1].querySelector('.activity-tile-skeleton')).toBeNull();
      expect(element().querySelectorAll('.carousel-dot').length).toBe(3);
    });

    it('requests a page when the arrows or the dots show it, and each page only once', () => {
      const spy = serve(23);
      component.getActivities();
      fixture.detectChanges();
      const carousel = element().querySelector('.activity-carousel') as HTMLElement;
      const scrollTo = spyOn(carousel, 'scrollTo');
      const arrows = Array.from(
        element().querySelectorAll('.carousel-arrow'),
      ) as HTMLButtonElement[];
      const dots = Array.from(element().querySelectorAll('.carousel-dot')) as HTMLButtonElement[];

      expect(arrows[0].disabled).toBeTrue();
      arrows[1].click();
      fixture.detectChanges();
      expect(component.pageIndex).toBe(1);
      expect(dots[1].classList).toContain('active');
      expect(spy.calls.mostRecent().args).toEqual([20, 10]);
      expect(tiles(element().querySelectorAll('.activity-page')[2])).toEqual(['A21', 'A22', 'A23']);

      dots[2].click();
      dots[0].click();
      fixture.detectChanges();
      expect(component.pageIndex).toBe(0);
      expect(scrollTo).toHaveBeenCalledTimes(3);
      expect(spy).toHaveBeenCalledTimes(3);

      component.goToPage(3);
      expect(component.pageIndex).toBe(0);
    });

    it('asks the server for the list again when a new activity arrives', () => {
      const events = new Subject<ActivityEvent>();
      spyOn(TestBed.inject(SseService), 'connectToActivities').and.returnValue(events);
      const spy = serve(10);
      component.subscribeToRealTimeActivities();
      component.getActivities();
      fixture.detectChanges();
      spy.calls.reset();

      events.next({ type: 'new-activity', activity: activity(1) });
      expect(spy).not.toHaveBeenCalled();

      events.next({ type: 'new-activity', activity: activity(99) });
      expect(spy.calls.allArgs()).toEqual([[0, 10]]);
      expect(component.loading).toBeFalse();
    });

    describe('activation and deactivation (#204)', () => {
      let events: Subject<ActivityEvent>;
      const updated = (id: number, isActive: boolean) =>
        events.next({ type: 'activity-updated', activity: { ...activity(id), isActive } });

      beforeEach(() => {
        events = new Subject<ActivityEvent>();
        spyOn(TestBed.inject(SseService), 'connectToActivities').and.returnValue(events);
        component.subscribeToRealTimeActivities();
      });

      it('takes a deactivated activity off the screen at once, then asks the server', () => {
        const getToday = spyOn(TestBed.inject(ActivityService), 'getTodayActivities');
        getToday.and.returnValue(
          of({ success: true, message: '', data: [activity(1), activity(2), activity(3)] }),
        );
        component.getActivities();
        fixture.detectChanges();
        // The server has not answered yet when the tile leaves the screen.
        getToday.and.returnValue(NEVER);
        getToday.calls.reset();

        updated(2, false);
        fixture.detectChanges();

        expect(tiles(element())).toEqual(['A1', 'A3']);
        expect(component.total).toBe(2);
        expect(getToday.calls.allArgs()).toEqual([[0, 10]]);
        expect(component.loading).toBeFalse();
      });

      it('ignores the deactivation of an activity that it does not list', () => {
        const spy = serve(3);
        component.getActivities();
        fixture.detectChanges();
        spy.calls.reset();

        updated(42, false);
        expect(spy).not.toHaveBeenCalled();
        expect(tiles(element())).toEqual(['A1', 'A2', 'A3']);
      });

      it('asks the server again when an activity is activated or changed', () => {
        const spy = serve(3);
        component.getActivities();
        fixture.detectChanges();
        spy.calls.reset();

        updated(42, true);
        expect(spy.calls.allArgs()).toEqual([[0, 10]]);
        updated(1, true);
        expect(spy).toHaveBeenCalledTimes(2);
        expect(component.loading).toBeFalse();
      });

      it('sends a member who chose the deactivated activity back to the list', () => {
        serve(3);
        component.getActivities();
        component.selectedActivities = [activity(2)];
        component.currentStep = 2;

        updated(2, false);

        expect(component.currentStep).toBe(1);
        expect(component.selectedActivities).toEqual([]);
        expect(component.showErrorModal).toBeTrue();
        expect(component.errorTitle).toBe('activityStatus.inactiveCheckinTitle');
        expect(component.errorMessage).toBe('activityStatus.inactiveCheckinMessage');
      });

      it('stays on the list when the chosen activity is deactivated before the next step', fakeAsync(() => {
        serve(3);
        component.getActivities();
        component.toggleActivity(activity(2));
        updated(2, false);
        tick(500);
        expect(component.currentStep).toBe(1);
        expect(component.selectedActivities).toEqual([]);
      }));

      it('shows that the activity is inactive when the check-in gets a 409', () => {
        const spy = serve(3);
        component.getActivities();
        fixture.detectChanges();
        spy.calls.reset();
        const toast = spyOn(TestBed.inject(ToastService), 'showToast');
        spyOn(TestBed.inject(CheckinService), 'createCheckin').and.returnValue(
          throwError(() => ({ status: 409, error: { message: INACTIVE_ACTIVITY_MESSAGE } })),
        );
        component.selectedActivities = [activity(2)];
        component.currentStep = 3;

        component.badgeScanned(JSON.stringify({ registrationNumber: 12, signature: 'sig' }));
        fixture.detectChanges();

        expect(component.showErrorModal).toBeTrue();
        expect(component.errorTitle).toBe('activityStatus.inactiveCheckinTitle');
        expect(component.errorMessage).toBe('activityStatus.inactiveCheckinMessage');
        expect(toast).not.toHaveBeenCalled();
        expect(component.currentStep).toBe(1);
        expect(component.isSubmittingCheckin).toBeFalse();
        // The list comes from the server again, without the inactive activity.
        expect(spy).toHaveBeenCalledTimes(1);
      });
    });

    it('requests only the active activities of today', () => {
      const http = TestBed.inject(HttpTestingController);
      component.getActivities();
      const requests = http.match(r => r.url.includes('/activities?today=true'));
      expect(requests.length).toBeGreaterThan(0);
      for (const request of requests) expect(request.request.url).toContain('isActive=true');
    });

    it('starts on the first page again after a check-in', () => {
      component.pageIndex = 2;
      component.reset();
      expect(component.pageIndex).toBe(0);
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

  describe('visitor badges (#138)', () => {
    const openLab = { id: 4, name: 'Open lab', acceptsVisitors: true } as Activity;
    const visitorQR = JSON.stringify({ visitorBadgeId: 3, signature: 'f00d' });
    const element = () => fixture.nativeElement as HTMLElement;

    it('reads a member badge, a visitor badge and an old member card', () => {
      expect(parseQRData(JSON.stringify({ registrationNumber: 12, signature: 'sig' }))).toEqual({
        kind: 'member',
        registrationNumber: 12,
        signature: 'sig',
      });
      expect(parseQRData(visitorQR)).toEqual({
        kind: 'visitor',
        visitorBadgeId: 3,
        signature: 'f00d',
      });
      expect(parseQRData('https://acm.mg/profil?reg=45')).toEqual({
        kind: 'member',
        registrationNumber: 45,
        signature: '',
      });
    });

    it('refuses a QR code that is not a badge', () => {
      expect(parseQRData(JSON.stringify({ visitorBadgeId: 3 }))).toBeNull();
      expect(parseQRData(JSON.stringify({ visitorBadgeId: '3', signature: 'f00d' }))).toBeNull();
      expect(parseQRData(JSON.stringify({ signature: 'f00d' }))).toBeNull();
      expect(parseQRData('hello')).toBeNull();
    });

    it('sends the body that follows the kind of the badge', () => {
      const checkIn = new Date('2026-12-11T06:00:00Z');
      const checkOut = new Date('2026-12-11T08:30:00Z');
      expect(
        checkinPayload(
          { kind: 'visitor', visitorBadgeId: 3, signature: 'f00d' },
          4,
          checkOut,
          checkIn,
        ),
      ).toEqual({
        activityId: 4,
        checkInTime: checkIn,
        checkOutTime: checkOut,
        signature: 'f00d',
        visitorBadgeId: 3,
      });
      expect(
        checkinPayload(
          { kind: 'member', registrationNumber: 12, signature: 's' },
          4,
          checkOut,
          checkIn,
        ),
      ).toEqual({
        activityId: 4,
        checkInTime: checkIn,
        checkOutTime: checkOut,
        signature: 's',
        registrationNumber: 12,
      });
    });

    it('posts the visitor badge, then shows its label, the activity and the leaving time', () => {
      const create = spyOn(TestBed.inject(CheckinService), 'createCheckin').and.returnValue(
        of({
          success: true,
          message: '',
          data: {
            id: 9,
            activityId: 4,
            visitorBadgeId: 3,
            checkInTime: new Date(),
            Member: null,
            VisitorBadge: { id: 3, label: 'Visitor 03' },
          },
        }),
      );
      component.loading = false;
      component.selectedActivities = [openLab];
      component.currentStep = 3;
      component.selectedTime = { hour: 23, minute: 55 };

      component.badgeScanned(visitorQR);
      fixture.detectChanges();

      const body = create.calls.mostRecent().args[0] as unknown as Record<string, unknown>;
      expect(body['visitorBadgeId']).toBe(3);
      expect(body['signature']).toBe('f00d');
      expect('registrationNumber' in body).toBeFalse();
      expect(component.currentStep).toBe(4);
      expect(component.welcomeVisitor).toEqual({
        label: 'Visitor 03',
        activity: 'Open lab',
        leaving: '23:55',
      });
      expect(element().querySelector('[data-testid="visitor-welcome"]')).not.toBeNull();
      expect(element().querySelector('.welcome-title')?.textContent).toContain(
        'visitors.kiosk.welcome',
      );
      expect(element().querySelector('.go-section')).toBeNull();
    });

    it('keeps the welcome of a member for a member badge', () => {
      spyOn(TestBed.inject(CheckinService), 'createCheckin').and.returnValue(
        of({
          success: true,
          message: '',
          data: { id: 9, activityId: 4, registrationNumber: 12, checkInTime: new Date() },
        }),
      );
      component.loading = false;
      component.selectedActivities = [openLab];
      component.currentStep = 3;
      component.badgeScanned(JSON.stringify({ registrationNumber: 12, signature: 'sig' }));
      fixture.detectChanges();

      expect(component.welcomeVisitor).toBeNull();
      expect(element().querySelector('[data-testid="visitor-welcome"]')).toBeNull();
      expect(element().querySelector('.welcome-title')?.textContent).toContain('checkin.welcome');
    });

    it('sends the visitor back to the activities when the activity refuses visitors', () => {
      spyOn(TestBed.inject(CheckinService), 'createCheckin').and.returnValue(
        throwError(() => ({ status: 409, error: { message: ACTIVITY_REFUSES_VISITORS_MESSAGE } })),
      );
      const toast = spyOn(TestBed.inject(ToastService), 'showToast');
      component.selectedActivities = [{ id: 5, name: 'Chess club' } as Activity];
      component.currentStep = 3;

      component.badgeScanned(visitorQR);
      fixture.detectChanges();

      expect(component.showErrorModal).toBeTrue();
      expect(component.errorTitle).toBe('visitors.kiosk.refusedTitle');
      expect(component.errorMessage).toBe('visitors.kiosk.refusedMessage');
      expect(component.errorConfirmText).toBe('visitors.kiosk.backToActivities');
      expect(toast).not.toHaveBeenCalled();
      expect(component.currentStep).toBe(1);
      expect(component.selectedActivities).toEqual([]);

      component.closeErrorModal();
      expect(component.errorConfirmText).toBe('');
    });

    it('says that an inactive visitor badge is inactive', () => {
      spyOn(TestBed.inject(CheckinService), 'createCheckin').and.returnValue(
        throwError(() => ({ status: 409, error: { message: INACTIVE_VISITOR_BADGE_MESSAGE } })),
      );
      component.selectedActivities = [openLab];

      component.badgeScanned(visitorQR);

      expect(component.showErrorModal).toBeTrue();
      expect(component.errorTitle).toBe('visitors.kiosk.inactiveTitle');
      expect(component.errorMessage).toBe('visitors.kiosk.inactiveMessage');
      expect(component.currentStep).toBe(1);
    });

    it('treats a deleted visitor badge as an invalid QR code', () => {
      spyOn(TestBed.inject(CheckinService), 'createCheckin').and.returnValue(
        throwError(() => ({ status: 404, error: { message: UNKNOWN_VISITOR_BADGE_MESSAGE } })),
      );
      component.selectedActivities = [openLab];

      component.badgeScanned(visitorQR);

      expect(component.showErrorModal).toBeTrue();
      expect(component.errorTitle).toBe('Invalid QR Code');
    });

    it('marks the activities that accept visitors, without a pill', () => {
      spyOn(TestBed.inject(ActivityService), 'getTodayActivities').and.returnValue(
        of({
          success: true,
          message: '',
          data: [openLab, { id: 5, name: 'Chess club', acceptsVisitors: false } as Activity],
          pagination: { offset: 0, limit: 10, total: 2, hasMore: false },
        }),
      );
      component.getActivities();
      component.loading = false;
      fixture.detectChanges();

      const marks = element().querySelectorAll('[data-testid="visitors-welcome"]');
      expect(marks.length).toBe(1);
      // The picture of a visitor badge, named for the screen readers.
      expect(marks[0].tagName.toLowerCase()).toBe('app-visitor-badge-icon');
      expect(marks[0].querySelector('svg')).not.toBeNull();
      expect(marks[0].getAttribute('role')).toBe('img');
      expect(marks[0].getAttribute('aria-label')).toBe('visitors.welcome');
      expect(marks[0].closest('.activity-tile')?.textContent).toContain('Open lab');
      // On the top right corner of the square of the activity.
      expect(marks[0].parentElement?.classList).toContain('activity-tile-emoji');
      expect(marks[0].classList).toContain('tile-visitor-badge');
      expect(element().querySelector('[data-testid="visitors-kiosk-note"]')).toBeNull();
    });
  });
});
