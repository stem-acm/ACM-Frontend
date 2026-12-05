import { HttpInterceptorFn, HttpRequest, HttpResponse, HttpHandlerFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { HttpCacheService } from './services/http-cache.service';
import { of } from 'rxjs';
import { tap } from 'rxjs/operators';
import { BACKGROUND_REQUEST } from './services/member-photo.service';

function shouldSkipCache(url: string): boolean {
  return url.includes('/auth/');
}

/**
 * Splits an absolute (`http://host/api/members/1`) or relative (`/api/members/1`) URL.
 * Production serves the API from a relative `/api` path, and cache keys are relative too,
 * so a URL that the URL parser rejects is already in the shape the cache stores.
 */
function splitUrl(url: string): { origin: string; path: string } {
  try {
    const u = new URL(url);
    return { origin: u.origin, path: u.pathname };
  } catch {
    return { origin: '', path: url.split(/[?#]/)[0] };
  }
}

function pathPrefix(url: string): string {
  const { origin, path } = splitUrl(url);
  return origin + path;
}

function collectionPrefix(url: string): string {
  const { origin, path } = splitUrl(url);
  return origin + path.replace(/\/[^/]+$/, '');
}

export const cacheInterceptor: HttpInterceptorFn = (
  req: HttpRequest<unknown>,
  next: HttpHandlerFn,
) => {
  if (req.context.get(BACKGROUND_REQUEST)) return next(req);

  const cache = inject(HttpCacheService);
  const url = req.urlWithParams;

  if (req.method === 'GET' && !shouldSkipCache(url)) {
    const cached = cache.get(url);
    if (cached) {
      return of(cached);
    }
    return next(req).pipe(
      tap(event => {
        if (event instanceof HttpResponse) {
          cache.set(url, event);
        }
      }),
    );
  }

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    return next(req).pipe(
      tap(event => {
        if (event instanceof HttpResponse && event.ok) {
          cache.invalidate(pathPrefix(url));
          cache.invalidate(collectionPrefix(url));
        }
      }),
    );
  }

  return next(req);
};
