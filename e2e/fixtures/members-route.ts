import { Page } from '@playwright/test';

export interface MockMember {
  registrationNumber: number;
  firstName: string;
  lastName: string | null;
  createdAt: string;
  [field: string]: unknown;
}

/**
 * Serves GET /api/members from a fixed list like the API does: it applies `sortBy`
 * (`name` or `createdAt`), `order`, `offset` and `limit`, and returns the page with its total.
 * The tab and the filters are not applied: every tab returns the whole list.
 * Serves GET /api/members/counts with that list in each tab and 0 for each filter option.
 */
export async function routeMembers(page: Page, members: MockMember[]): Promise<void> {
  await page.route(
    url => url.pathname === '/api/members/counts',
    route =>
      route.fulfill({
        json: {
          success: true,
          data: {
            tabs: { all: members.length, print: members.length, complete: members.length },
            occupations: { student: 0, unemployed: 0, employee: 0, entrepreneur: 0 },
            studyPlaces: {},
            joined: { month: 0, '3m': 0, year: 0, old: 0 },
            lastVisit: { '30d': 0, inactive90: 0, never: 0 },
          },
        },
      }),
  );
  await page.route(
    url => url.pathname === '/api/members',
    async route => {
      const params = new URL(route.request().url()).searchParams;
      const offset = Number(params.get('offset') ?? 0);
      const limit = Math.min(Number(params.get('limit') ?? 50), 100);
      const direction = params.get('order') === 'desc' ? -1 : 1;
      const name = (m: MockMember) => `${m.lastName ?? ''} ${m.firstName}`.trim().toLowerCase();
      const newest = (a: MockMember, b: MockMember) =>
        Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
        b.registrationNumber - a.registrationNumber;
      const sorted = [...members].sort((a, b) => {
        if (params.get('sortBy') === 'name') {
          return direction * name(a).localeCompare(name(b)) || newest(a, b);
        }
        if (params.get('sortBy') === 'createdAt') return -direction * newest(a, b);
        return direction * (a.registrationNumber - b.registrationNumber);
      });
      await route.fulfill({
        json: {
          success: true,
          data: sorted.slice(offset, offset + limit),
          pagination: {
            offset,
            limit,
            total: members.length,
            hasMore: offset + limit < members.length,
          },
        },
      });
    },
  );
}
