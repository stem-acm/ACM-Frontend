import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { AppComponent } from './app.component';
import { AuthService } from './services/auth.service';
import { ToastService } from './services/toast.service';
import { User } from './interfaces/user';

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

describe('AppComponent navigation visibility', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent, TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();
  });

  it('hides navigation on the login route even if a user is present', () => {
    const router = TestBed.inject(Router);
    spyOnProperty(router, 'url', 'get').and.returnValue('/auth?returnUrl=/');
    TestBed.inject(AuthService).setUser(testUser);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-navbar')).toBeNull();
  });

  it('removes navigation immediately when the session is cleared', () => {
    TestBed.inject(AuthService).setUser(testUser);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-navbar')).not.toBeNull();
    TestBed.inject(AuthService).logout();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-navbar')).toBeNull();
  });
});

describe('AppComponent check-in sign-out', () => {
  const kiosk: User = {
    ...testUser,
    role: 'checkin',
    permissions: { 'checkins.create': true, 'activities.view': true },
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent, TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();
    spyOnProperty(TestBed.inject(Router), 'url', 'get').and.returnValue('/checkin');
  });
  afterEach(() => TestBed.inject(AuthService).logout());

  function render(user: User, showCheckinSignout: boolean) {
    TestBed.inject(AuthService).setUser(user);
    const fixture = TestBed.createComponent(AppComponent);
    fixture.componentInstance.showCheckinSignout = showCheckinSignout;
    fixture.detectChanges();
    return fixture.nativeElement.querySelector(
      '[data-testid="checkin-signout"]',
    ) as HTMLButtonElement | null;
  }

  it('has no sign-out control for a checkin user in production', () => {
    expect(render(kiosk, false)).toBeNull();
  });

  it('shows the sign-out control to a checkin user in development, and it signs out', () => {
    const button = render(kiosk, true);
    expect(button).not.toBeNull();
    const navigate = spyOn(TestBed.inject(Router), 'navigateByUrl').and.resolveTo(true);
    button!.click();
    expect(TestBed.inject(AuthService).user).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/auth');
  });

  it('does not add the control for other roles on the check-in page', () => {
    expect(render(testUser, true)).toBeNull();
  });
});

describe('AppComponent toast', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent, TranslateModule.forRoot()],
      providers: [provideHttpClient(), provideRouter([])],
    }).compileComponents();
  });

  it('displays messages sent through ToastService', () => {
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    TestBed.inject(ToastService).showToast('Member not found');
    fixture.detectChanges();
    const alert = fixture.nativeElement.querySelector('app-toast [role="alert"]');
    expect(alert?.textContent).toContain('Member not found');
  });
});
