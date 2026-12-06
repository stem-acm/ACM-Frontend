import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '@/app/services/auth.service';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = localStorage.getItem('token');
  // Si un token existe, on ajoute l'en-tête Authorization
  const request = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(request).pipe(
    catchError((error: unknown) => {
      // The backend ended the session (the daily reset of the `checkin` role): sign out at once,
      // even if the clock of the device is late for the timer of AuthService.
      if (
        token &&
        error instanceof HttpErrorResponse &&
        error.status === 401 &&
        error.error?.message === 'Session expired' &&
        localStorage.getItem('token') === token
      ) {
        auth.logout();
        void router.navigateByUrl('/auth');
      }
      return throwError(() => error);
    }),
  );
};
