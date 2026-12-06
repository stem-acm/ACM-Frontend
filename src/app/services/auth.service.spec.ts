import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { User } from '../interfaces/user';
import { environment } from '@/environments/environment';

const testUser: User = {
  id: 1,
  username: 'tester',
  email: 'test@example.com',
  role: 'admin',
  active: true,
  createdAt: '',
  updatedAt: '',
  permissions: { 'dashboard.view': true },
};

describe('AuthService session', () => {
  let service: AuthService;
  let http: HttpTestingController;
  beforeEach(() => {
    localStorage.removeItem('token');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    http.verify();
    localStorage.removeItem('token');
  });

  it('stores the token and publishes the user together on login', () => {
    service.login({ username: 'tester', password: 'password' }).subscribe();
    http
      .expectOne(`${environment.API_URL}/auth/login`)
      .flush({ success: true, data: { user: testUser, token: 'token' } });
    expect(service.isLoggedIn()).toBeTrue();
    expect(service.user).toEqual(testUser);
    service.logout();
    expect(service.user).toBeNull();
    expect(service.getToken()).toBeNull();
  });

  it('clears a previous user when there is no token', () => {
    service.setUser(testUser);
    service.verifyToken().subscribe({ error: error => expect(error).toBeTruthy() });
    expect(service.user).toBeNull();
    http.expectNone(`${environment.API_URL}/auth/token`);
  });

  it('shares concurrent verification and clears rejected sessions', () => {
    service.saveToken('expired');
    service.setUser(testUser);
    service.verifyToken().subscribe({ error: error => expect(error).toBeTruthy() });
    service.verifyToken().subscribe({ error: error => expect(error).toBeTruthy() });
    http
      .expectOne(`${environment.API_URL}/auth/token`)
      .flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(service.user).toBeNull();
    expect(service.getToken()).toBeNull();
  });

  it('rejects unsuccessful verification responses', () => {
    service.saveToken('invalid');
    service.setUser(testUser);
    service.verifyToken().subscribe({ error: error => expect(error).toBeTruthy() });
    http.expectOne(`${environment.API_URL}/auth/token`).flush({ success: false, data: testUser });
    expect(service.user).toBeNull();
    expect(service.isLoggedIn()).toBeFalse();
  });

  it('does not restore a user when verification finishes after logout', () => {
    service.saveToken('token');
    service.verifyToken().subscribe({ error: error => expect(error).toBeTruthy() });
    service.logout();
    http.expectOne(`${environment.API_URL}/auth/token`).flush({ success: true, data: testUser });
    expect(service.user).toBeNull();
  });
});

const checkinUser: User = {
  ...testUser,
  id: 2,
  username: 'kiosk',
  role: 'checkin',
  permissions: { 'checkins.create': true, 'activities.view': true },
};

describe('AuthService checkin role', () => {
  let service: AuthService;
  let router: Router;

  beforeEach(() => {
    localStorage.removeItem('token');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    service = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
    spyOn(router, 'navigateByUrl').and.resolveTo(true);
    jasmine.clock().install();
  });
  afterEach(() => {
    jasmine.clock().uninstall();
    service.logout();
  });

  it('sends a checkin user to /checkin, although activities.view would open /activity', () => {
    service.setUser(checkinUser);
    expect(service.isCheckinOnly()).toBeTrue();
    expect(service.firstAllowedRoute()).toBe('/checkin');
    service.setUser({ ...testUser, permissions: { 'activities.view': true } });
    expect(service.isCheckinOnly()).toBeFalse();
    expect(service.firstAllowedRoute()).toBe('/activity');
  });

  it('signs a checkin user out at 12:00 AM UTC+3', () => {
    // 23:59:00 in UTC+3.
    jasmine.clock().mockDate(new Date('2026-12-06T20:59:00.000Z'));
    service.saveToken('token');
    service.setUser({ ...checkinUser, sessionExpiresAt: null });
    jasmine.clock().tick(59_000);
    expect(service.user).not.toBeNull();
    jasmine.clock().tick(1_000);
    expect(service.user).toBeNull();
    expect(service.getToken()).toBeNull();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/auth');
  });

  it('uses the session end given by the backend', () => {
    jasmine.clock().mockDate(new Date('2026-12-06T10:00:00.000Z'));
    service.saveToken('token');
    service.setUser({ ...checkinUser, sessionExpiresAt: '2026-12-06T10:00:05.000Z' });
    jasmine.clock().tick(5_000);
    expect(service.user).toBeNull();
  });

  it('does not sign out other roles, nor a checkin user who already left', () => {
    jasmine.clock().mockDate(new Date('2026-12-06T20:59:00.000Z'));
    service.saveToken('token');
    service.setUser(testUser);
    jasmine.clock().tick(24 * 60 * 60 * 1000);
    expect(service.user).toEqual(testUser);

    service.setUser(checkinUser);
    service.logout();
    jasmine.clock().tick(24 * 60 * 60 * 1000);
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });
});
