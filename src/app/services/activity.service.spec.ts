import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';

import { ActivityService } from './activity.service';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { BACKGROUND_REQUEST } from './member-photo.service';

describe('ActivityService', () => {
  let service: ActivityService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: unitTestProviders });
    service = TestBed.inject(ActivityService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('requests a page of the active activities of today without the HTTP cache (#207, #204)', () => {
    const http = TestBed.inject(HttpTestingController);
    service.getTodayActivities(10, 10).subscribe();
    const request = http.expectOne(r =>
      r.url.endsWith('/activities?today=true&isActive=true&offset=10&limit=10'),
    );
    expect(request.request.context.get(BACKGROUND_REQUEST)).toBeTrue();
    request.flush({ success: true, message: '', data: [] });
    http.verify();
  });

  describe('active status (#204)', () => {
    let http: HttpTestingController;
    beforeEach(() => (http = TestBed.inject(HttpTestingController)));
    afterEach(() => http.verify());

    it('lists every activity when no status is given', () => {
      service.getAllActivity(0, 100).subscribe();
      const request = http.expectOne(r => r.url.includes('/activities?'));
      expect(request.request.url).not.toContain('isActive');
      request.flush({ success: true, message: '', data: [] });
    });

    for (const isActive of [true, false]) {
      it(`passes isActive=${isActive} to the list`, () => {
        service.getAllActivity(0, 10, '', 'name', 'asc', { isActive }).subscribe();
        const request = http.expectOne(r => r.url.includes('/activities?'));
        expect(request.request.url).toMatch(new RegExp(`[?&]isActive=${isActive}(&|$)`));
        request.flush({ success: true, message: '', data: [] });
      });
    }

    it('passes the type, day and period filters, and leaves out the empty ones', () => {
      service
        .getAllActivity(0, 10, 'club', 'name', 'asc', {
          isPeriodic: false,
          dayOfWeek: 'monday',
          period: 'upcoming',
        })
        .subscribe();
      const request = http.expectOne(r => r.url.includes('/activities?'));
      const params = new URLSearchParams(request.request.url.split('?')[1]);
      expect(params.get('search')).toBe('club');
      expect(params.get('isPeriodic')).toBe('false');
      expect(params.get('dayOfWeek')).toBe('monday');
      expect(params.get('period')).toBe('upcoming');
      expect(params.has('isActive')).toBeFalse();
      request.flush({ success: true, message: '', data: [] });
    });

    it('sends only the status to PUT /activities/:id', () => {
      service.setActivityActive(7, false).subscribe();
      const request = http.expectOne(r => r.url.endsWith('/activities/7'));
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({ isActive: false });
      request.flush({ success: true, message: '', data: { id: 7, isActive: false } });
    });

    it('keeps the status when the whole activity is updated', () => {
      service
        .updateActivity({
          id: 3,
          name: 'A',
          isPeriodic: true,
          startTime: '08:00:00',
          endTime: '09:00:00',
          isActive: false,
        })
        .subscribe();
      const request = http.expectOne(r => r.url.endsWith('/activities/3'));
      expect(request.request.body.isActive).toBeFalse();
      request.flush({ success: true, message: '', data: {} });
    });
  });
});
