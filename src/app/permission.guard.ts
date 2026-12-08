import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '@/app/services/auth.service';

export const permissionGuard: CanActivateFn = async route => {
  const auth = inject(AuthService);
  const router = inject(Router);
  try {
    await firstValueFrom(auth.verifyToken());
    // A `checkin` user stays on the check-in page, even on routes its permissions would open.
    if (auth.isCheckinOnly()) {
      return route.routeConfig?.path === 'checkin' ? true : router.parseUrl('/checkin');
    }
    const feature = route.data['permission'] as string;
    return auth.can(feature) ? true : router.parseUrl(auth.firstAllowedRoute());
  } catch {
    return router.parseUrl('/auth');
  }
};

export const authenticatedGuard: CanActivateFn = async route => {
  const auth = inject(AuthService);
  const router = inject(Router);
  try {
    await firstValueFrom(auth.verifyToken());
    if (auth.isCheckinOnly() && route.routeConfig?.path !== 'checkin') {
      return router.parseUrl('/checkin');
    }
    return true;
  } catch {
    return router.parseUrl('/auth');
  }
};

export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  try {
    await firstValueFrom(auth.verifyToken());
    const destination = auth.firstAllowedRoute();
    return destination === '/auth' ? true : router.parseUrl(destination);
  } catch {
    return true;
  }
};
