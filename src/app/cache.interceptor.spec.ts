import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { cacheInterceptor } from './cache.interceptor';

describe('cacheInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([cacheInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('serves a repeated read from the cache', () => {
    http.get('/api/members?offset=0').subscribe();
    backend.expectOne('/api/members?offset=0').flush({ success: true, data: [1] });

    let cached: unknown;
    http.get('/api/members?offset=0').subscribe(response => (cached = response));
    expect(cached).toEqual({ success: true, data: [1] });
    backend.expectNone('/api/members?offset=0');
  });

  // Production serves the API from the relative `/api` path, so DELETE invalidation
  // must work without an origin. Otherwise the table refetches the deleted list.
  for (const collection of ['members', 'activities']) {
    it(`drops cached ${collection} reads after a relative DELETE`, () => {
      const collectionUrl = `/api/${collection}?offset=0`;
      http.get(collectionUrl).subscribe();
      backend.expectOne(collectionUrl).flush({ success: true, data: [1, 2] });

      http.delete(`/api/${collection}/1`).subscribe();
      backend.expectOne(`/api/${collection}/1`).flush({ success: true });

      http.get(collectionUrl).subscribe();
      backend.expectOne(collectionUrl).flush({ success: true, data: [2] });
    });
  }
});
