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
 */
export async function routeMembers(page: Page, members: MockMember[]): Promise<void> {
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
