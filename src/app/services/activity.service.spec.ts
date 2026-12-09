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

  it('requests a page of the activities of today without the HTTP cache (#207)', () => {
    const http = TestBed.inject(HttpTestingController);
    service.getTodayActivities(10, 10).subscribe();
    const request = http.expectOne(r =>
      r.url.endsWith('/activities?today=true&offset=10&limit=10'),
    );
    expect(request.request.context.get(BACKGROUND_REQUEST)).toBeTrue();
    request.flush({ success: true, message: '', data: [] });
    http.verify();
  });
});
