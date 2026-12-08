import { nextCheckinSessionReset } from './session-reset.util';

describe('nextCheckinSessionReset', () => {
  it('is the next 12:00 AM in UTC+3 (21:00 UTC)', () => {
    const at = (iso: string) => nextCheckinSessionReset(new Date(iso)).toISOString();
    expect(at('2026-12-06T10:00:00.000Z')).toBe('2026-12-06T21:00:00.000Z');
    expect(at('2026-12-06T20:59:59.999Z')).toBe('2026-12-06T21:00:00.000Z');
    expect(at('2026-12-06T21:00:00.000Z')).toBe('2026-12-07T21:00:00.000Z');
    expect(at('2026-12-31T22:00:00.000Z')).toBe('2027-01-01T21:00:00.000Z');
  });
});
