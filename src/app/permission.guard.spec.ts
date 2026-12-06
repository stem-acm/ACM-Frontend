import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { of } from 'rxjs';
import { User } from '@/app/interfaces/user';
import { AuthService } from '@/app/services/auth.service';
import { unitTestProviders } from '@/testing/unit-test-providers';
import { authenticatedGuard, guestGuard, permissionGuard } from './permission.guard';

const user = (role: User['role'], permissions: Record<string, boolean>): User => ({
  id: 1,
  username: role,
  email: `${role}@example.com`,
  role,
  active: true,
  createdAt: '',
  updatedAt: '',
  permissions,
});

const checkin = user('checkin', { 'checkins.create': true, 'activities.view': true });
const volunteer = user('volunteer', { 'activities.view': true, 'checkins.create': true });

function route(path: string, permission: string): ActivatedRouteSnapshot {
  return { routeConfig: { path }, data: { permission } } as unknown as ActivatedRouteSnapshot;
}

describe('permission guards', () => {
  let auth: AuthService;
  let router: Router;
  const state = {} as RouterStateSnapshot;

  function signIn(signedIn: User) {
    localStorage.setItem('token', 'token');
    spyOn(auth, 'verifyToken').and.callFake(() => {
      auth.setUser(signedIn);
      return of({ success: true, message: '', data: signedIn });
    });
  }

  const run = (guard: typeof permissionGuard, snapshot: ActivatedRouteSnapshot) =>
    TestBed.runInInjectionContext(() => guard(snapshot, state)) as Promise<boolean | UrlTree>;

  const url = (result: boolean | UrlTree) =>
    result instanceof UrlTree ? router.serializeUrl(result) : result;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: unitTestProviders });
    auth = TestBed.inject(AuthService);
    router = TestBed.inject(Router);
  });
  afterEach(() => auth.logout());

  it('lets a checkin user open /checkin only', async () => {
    signIn(checkin);
    expect(await run(permissionGuard, route('checkin', 'checkins.create'))).toBeTrue();
    for (const [path, permission] of [
      ['activity', 'activities.view'],
      ['', 'dashboard.view'],
      ['members', 'members.view'],
      ['setting', 'settings.manage'],
      ['my-profile', 'profile.edit'],
    ]) {
      expect(url(await run(permissionGuard, route(path, permission)))).toBe('/checkin');
    }
    expect(url(await run(authenticatedGuard, route('members', 'members.view')))).toBe('/checkin');
  });

  it('sends a signed-in checkin user from /auth to /checkin', async () => {
    signIn(checkin);
    expect(url(await run(guestGuard, route('auth', '')))).toBe('/checkin');
  });

  it('keeps the permission rules of the other roles', async () => {
    signIn(volunteer);
    expect(await run(permissionGuard, route('activity', 'activities.view'))).toBeTrue();
    expect(await run(permissionGuard, route('checkin', 'checkins.create'))).toBeTrue();
    expect(url(await run(permissionGuard, route('members', 'members.view')))).toBe('/activity');
  });
});
