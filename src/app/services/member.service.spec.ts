import { TestBed } from '@angular/core/testing';
import { HttpResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '@/environments/environment';
import { Member } from '@/app/interfaces/member';
import { HttpCacheService } from '@/app/services/http-cache.service';

import { MemberService } from './member.service';

describe('MemberService', () => {
  let service: MemberService;
  let http: HttpTestingController;

  const member: Member = {
    registrationNumber: 12,
    firstName: 'Ada',
    lastName: 'Lovelace',
    title: 'Miss',
    gender: 'female',
    birthDate: '1990-01-01',
    birthPlace: '',
    address: '',
    occupation: 'student',
    phoneNumber: '',
    studyOrWorkPlace: '',
    joinDate: '2026-01-01',
    profileImage: 'members/current.png',
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(MemberService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('creates a member as multipart data with an optional photo', () => {
    const photo = new File(['photo'], 'member.jpg', { type: 'image/jpeg' });
    service.addMember(member, photo).subscribe();

    const request = http.expectOne(`${environment.API_URL}/members`);
    expect(request.request.body instanceof FormData).toBeTrue();
    const body = request.request.body as FormData;
    expect(body.get('firstName')).toBe('Ada');
    expect(body.get('profileImage')).toBeNull();
    expect(body.get('photo')).toEqual(photo);
    expect(request.request.headers.has('Content-Type')).toBeFalse();
    request.flush({ success: true, data: member });
  });

  it('preserves the current photo unless removal is explicitly requested', () => {
    service.updateMember(member).subscribe();
    let request = http.expectOne(`${environment.API_URL}/members/12`);
    expect((request.request.body as FormData).get('photo')).toBeNull();
    expect((request.request.body as FormData).get('removeProfileImage')).toBeNull();
    request.flush({ success: true, data: member });

    service.updateMember(member, null, true).subscribe();
    request = http.expectOne(`${environment.API_URL}/members/12`);
    expect((request.request.body as FormData).get('removeProfileImage')).toBe('true');
    request.flush({ success: true, data: { ...member, profileImage: null } });
  });

  it('reads every page of members beyond the API limit of 100', () => {
    let received: Member[] = [];
    service.getEveryMember().subscribe(result => (received = result.data));

    const rows = (from: number, count: number) =>
      Array.from({ length: count }, (_, i) => ({ ...member, registrationNumber: from + i }));
    http
      .expectOne(request => request.url.includes('offset=0&limit=100'))
      .flush({
        success: true,
        data: rows(1, 100),
        pagination: { offset: 0, limit: 100, total: 101, hasMore: true },
      });
    http
      .expectOne(request => request.url.includes('offset=100&limit=100'))
      .flush({
        success: true,
        data: rows(101, 1),
        pagination: { offset: 100, limit: 100, total: 101, hasMore: false },
      });

    expect(received.length).toBe(101);
    expect(received[100].registrationNumber).toBe(101);
  });

  it('requests one page with its filters and sort as query parameters', () => {
    service
      .getMembersPage({
        offset: 200,
        limit: 100,
        search: 'Ada & Bob+1',
        studyPlaces: 'ENI,ISPM',
        sortBy: 'name',
        order: 'desc',
      })
      .subscribe();

    const request = http.expectOne(r => r.url === `${environment.API_URL}/members`);
    const params = request.request.params;
    expect(params.get('offset')).toBe('200');
    expect(params.get('limit')).toBe('100');
    expect(params.get('search')).toBe('Ada & Bob+1');
    expect(params.get('studyPlaces')).toBe('ENI,ISPM');
    expect(params.get('sortBy')).toBe('name');
    expect(params.get('order')).toBe('desc');
    // The search is URL-encoded: "&" and "+" do not split or change the parameter.
    expect(request.request.urlWithParams).toContain('search=Ada%20%26%20Bob%2B1');
    request.flush({ success: true, data: [], pagination: { offset: 200, limit: 100, total: 0 } });
  });

  it('sends the tab and the new filters of a page request', () => {
    service
      .getMembersPage({
        offset: 0,
        limit: 100,
        tab: 'print',
        occupations: 'student,employee',
        joined: '3m',
        lastVisit: 'inactive90',
        sortBy: 'lastVisit',
        order: 'desc',
      })
      .subscribe();

    const request = http.expectOne(r => r.url === `${environment.API_URL}/members`);
    const params = request.request.params;
    expect(params.get('tab')).toBe('print');
    expect(params.get('occupations')).toBe('student,employee');
    expect(params.get('joined')).toBe('3m');
    expect(params.get('lastVisit')).toBe('inactive90');
    expect(params.get('sortBy')).toBe('lastVisit');
    request.flush({ success: true, data: [] });
  });

  it('requests the counts with the tab, the search and the filters, and no page or sort', () => {
    let tabs = {};
    service
      .getMemberCounts({
        tab: 'complete',
        search: 'ada',
        studyPlaces: 'ENI',
        occupations: 'student',
        joined: 'month',
        lastVisit: 'never',
      })
      .subscribe(result => (tabs = result.data.tabs));

    const request = http.expectOne(r => r.url === `${environment.API_URL}/members/counts`);
    expect(request.request.method).toBe('GET');
    const params = request.request.params;
    expect(params.keys().sort()).toEqual([
      'joined',
      'lastVisit',
      'occupations',
      'search',
      'studyPlaces',
      'tab',
    ]);
    expect(params.get('tab')).toBe('complete');
    expect(params.get('joined')).toBe('month');
    request.flush({ success: true, data: { tabs: { all: 3, print: 1, complete: 2 } } });
    expect(tabs).toEqual({ all: 3, print: 1, complete: 2 });

    // The default tab and the empty filters are left out.
    service
      .getMemberCounts({ tab: 'all', search: '', occupations: '', joined: null, lastVisit: null })
      .subscribe();
    const empty = http.expectOne(r => r.url === `${environment.API_URL}/members/counts`);
    expect(empty.request.params.keys()).toEqual([]);
    empty.flush({ success: true, data: {} });
  });

  it('drops the cached list and the cached counts when cards are printed', () => {
    const cache = TestBed.inject(HttpCacheService);
    const listUrl = `${environment.API_URL}/members?offset=0&limit=100&tab=print`;
    const countsUrl = `${environment.API_URL}/members/counts?tab=print`;
    const otherUrl = `${environment.API_URL}/activities`;
    for (const url of [listUrl, countsUrl, otherUrl]) {
      cache.set(url, new HttpResponse({ body: {} }));
    }

    service.markCardsPrinted([12]).subscribe();
    http
      .expectOne(`${environment.API_URL}/members/card-prints`)
      .flush({ success: true, data: { cardPrintedAt: '2026-12-01T10:00:00.000Z' } });

    expect(cache.get(listUrl)).toBeNull();
    expect(cache.get(countsUrl)).toBeNull();
    expect(cache.get(otherUrl)).not.toBeNull();
    cache.invalidate();
  });

  it('leaves out empty filters of a page request', () => {
    service.getMembersPage({ offset: 0, limit: 100, search: '', studyPlaces: '' }).subscribe();

    const request = http.expectOne(r => r.url === `${environment.API_URL}/members`);
    expect(request.request.params.keys().sort()).toEqual(['limit', 'offset']);
    request.flush({ success: true, data: [] });
  });

  it('marks cards as printed and drops the cached member reads', () => {
    const invalidate = spyOn(TestBed.inject(HttpCacheService), 'invalidate');
    let printedAt = '';
    service.markCardsPrinted([12, 13]).subscribe(result => (printedAt = result.data.cardPrintedAt));

    const request = http.expectOne(`${environment.API_URL}/members/card-prints`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ registrationNumbers: [12, 13] });
    expect(invalidate).not.toHaveBeenCalled();
    request.flush({
      success: true,
      data: { cardPrintedAt: '2026-12-01T10:00:00.000Z', registrationNumbers: [12, 13] },
    });

    expect(printedAt).toBe('2026-12-01T10:00:00.000Z');
    expect(invalidate).toHaveBeenCalledWith(`${environment.API_URL}/members`);
  });

  it('never sends the stored print date, and sends an empty one only to clear it', () => {
    const invalidate = spyOn(TestBed.inject(HttpCacheService), 'invalidate');
    const printed = { ...member, cardPrintedAt: '2026-11-01T10:00:00.000Z' };

    service.updateMember(printed).subscribe();
    let request = http.expectOne(`${environment.API_URL}/members/12`);
    expect((request.request.body as FormData).has('cardPrintedAt')).toBeFalse();
    request.flush({ success: true, data: printed });
    expect(invalidate).toHaveBeenCalledWith(`${environment.API_URL}/members`);

    service.updateMember(printed, null, false, true).subscribe();
    request = http.expectOne(`${environment.API_URL}/members/12`);
    expect((request.request.body as FormData).getAll('cardPrintedAt')).toEqual(['']);
    request.flush({ success: true, data: { ...printed, cardPrintedAt: null } });
  });
});
