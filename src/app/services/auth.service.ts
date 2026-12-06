import { inject, Injectable, NgZone, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '@/environments/environment';
import { HttpClient } from '@angular/common/http';
import { HttpResult } from '@/app/types/httpResult';
import { User } from '@/app/interfaces/user';
import { MemberPhotoService } from '@/app/services/member-photo.service';
import { nextCheckinSessionReset } from '@/app/utils/session-reset.util';
import {
  BehaviorSubject,
  catchError,
  finalize,
  Observable,
  shareReplay,
  tap,
  throwError,
} from 'rxjs';

@Injectable({
  providedIn: 'root',
})
export class AuthService implements OnDestroy {
  private URL: string = environment.API_URL;
  private http = inject(HttpClient);
  private memberPhotos = inject(MemberPhotoService);
  private router = inject(Router);
  private zone = inject(NgZone);
  private userSubject = new BehaviorSubject<User | null>(null);
  private verification$?: Observable<HttpResult<User>>;
  private sessionResetTimer?: ReturnType<typeof setTimeout>;
  readonly user$ = this.userSubject.asObservable();

  get user(): User | null {
    return this.userSubject.value;
  }
  can(feature: string): boolean {
    return !!this.user?.permissions?.[feature];
  }
  /** A `checkin` user may only open the check-in page, whatever its permissions. */
  isCheckinOnly(): boolean {
    return this.user?.role === 'checkin';
  }
  setUser(user: User | null): void {
    this.userSubject.next(user);
    this.scheduleSessionReset(user);
  }
  ngOnDestroy(): void {
    this.clearSessionReset();
  }
  firstAllowedRoute(): string {
    if (this.isCheckinOnly()) return '/checkin';
    const routes: [string, string][] = [
      ['dashboard.view', '/'],
      ['members.view', '/members'],
      ['volunteers.view', '/volunteer'],
      ['activities.view', '/activity'],
      ['books.view', '/book'],
      ['checkins.view', '/checkin-history'],
      ['checkins.create', '/checkin'],
      ['settings.manage', '/setting'],
      ['profile.edit', '/my-profile'],
    ];
    return routes.find(([feature]) => this.can(feature))?.[1] ?? '/auth';
  }

  login(credentials: { username: string; password: string }) {
    return this.http
      .post<HttpResult<{ user: User; token: string }>>(`${this.URL}/auth/login`, credentials)
      .pipe(
        tap(result => {
          if (!result.success || !result.data?.token || !result.data.user) {
            throw new Error(result.message || 'Unauthorized');
          }
          this.saveToken(result.data.token);
          this.setUser(result.data.user);
        }),
      );
  }

  logout(): void {
    localStorage.removeItem('token');
    this.memberPhotos.clear();
    this.setUser(null);
  }

  /**
   * Signs a `checkin` user out at the daily reset (12:00 AM UTC+3). The backend refuses the
   * token after the reset too: this timer only brings the kiosk back to the sign-in page.
   */
  private scheduleSessionReset(user: User | null): void {
    this.clearSessionReset();
    if (user?.role !== 'checkin') return;
    const resetAt = user.sessionExpiresAt
      ? new Date(user.sessionExpiresAt)
      : nextCheckinSessionReset();
    const delay = Math.max(resetAt.getTime() - Date.now(), 0);
    // Outside the Angular zone, so that a pending timer does not keep the app unstable.
    this.zone.runOutsideAngular(() => {
      this.sessionResetTimer = setTimeout(
        () => this.zone.run(() => this.endSessionAtReset()),
        delay,
      );
    });
  }

  private clearSessionReset(): void {
    if (this.sessionResetTimer) clearTimeout(this.sessionResetTimer);
    this.sessionResetTimer = undefined;
  }

  private endSessionAtReset(): void {
    this.sessionResetTimer = undefined;
    if (this.user?.role !== 'checkin') return;
    this.logout();
    void this.router.navigateByUrl('/auth');
  }

  saveToken(token: string): void {
    localStorage.setItem('token', token);
  }

  getToken(): string | null {
    return localStorage.getItem('token');
  }

  isLoggedIn(): boolean {
    return !!this.getToken() && !!this.user;
  }

  verifyToken(): Observable<HttpResult<User>> {
    const token = this.getToken();
    if (!token) {
      this.setUser(null);
      return throwError(() => new Error('Unauthorized'));
    }
    if (this.verification$) return this.verification$;

    this.verification$ = this.http.get<HttpResult<User>>(`${this.URL}/auth/token`).pipe(
      tap(result => {
        // Ignore a response belonging to a session that has since ended or changed.
        if (this.getToken() !== token) throw new Error('Session changed');
        if (!result.success || !result.data) throw new Error(result.message || 'Unauthorized');
        this.setUser(result.data);
      }),
      catchError(error => {
        if (this.getToken() === token) this.logout();
        return throwError(() => error);
      }),
      finalize(() => {
        this.verification$ = undefined;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.verification$;
  }

  updateProfile(changes: {
    username?: string;
    email?: string;
    currentPassword: string;
    newPassword?: string;
  }) {
    return this.http
      .put<HttpResult<User>>(`${this.URL}/auth/profile`, changes)
      .pipe(tap(result => this.setUser(result.data)));
  }
}
