import { isChristmasDay, isChristmasSeason, isChristmasTime } from './christmas.util';

/** The default time zone of the app: Mahajanga, UTC+3. */
const MAHAJANGA = 'Indian/Antananarivo';

/** A wall-clock time in Mahajanga (UTC+3). */
const eat = (date: string, time = '10:00:00') => new Date(`${date}T${time}+03:00`);

describe('christmas util', () => {
  describe('isChristmasSeason', () => {
    it('starts on 1 December', () => {
      expect(isChristmasSeason(eat('2026-11-30'), MAHAJANGA)).toBeFalse();
      expect(isChristmasSeason(eat('2026-12-01'), MAHAJANGA)).toBeTrue();
    });

    it('ends after 6 January', () => {
      expect(isChristmasSeason(eat('2027-01-06'), MAHAJANGA)).toBeTrue();
      expect(isChristmasSeason(eat('2027-01-07'), MAHAJANGA)).toBeFalse();
    });

    it('is off in the middle of the year', () => {
      expect(isChristmasSeason(eat('2026-07-15'), MAHAJANGA)).toBeFalse();
    });

    it('reads the day in the time zone of the app', () => {
      // 30 November 22:00 UTC is already 1 December 01:00 in Mahajanga.
      const instant = new Date('2026-11-30T22:00:00Z');
      expect(isChristmasSeason(instant, MAHAJANGA)).toBeTrue();
      expect(isChristmasSeason(instant, 'UTC')).toBeFalse();
    });

    it('uses the device clock without a time zone', () => {
      expect(isChristmasSeason(new Date(2026, 11, 8))).toBeTrue();
      expect(isChristmasSeason(new Date(2026, 5, 8))).toBeFalse();
    });
  });

  describe('isChristmasDay', () => {
    it('is true on 24 and 25 December only', () => {
      expect(isChristmasDay(eat('2026-12-23'), MAHAJANGA)).toBeFalse();
      expect(isChristmasDay(eat('2026-12-24'), MAHAJANGA)).toBeTrue();
      expect(isChristmasDay(eat('2026-12-25'), MAHAJANGA)).toBeTrue();
      expect(isChristmasDay(eat('2026-12-26'), MAHAJANGA)).toBeFalse();
    });
  });

  describe('isChristmasTime', () => {
    it('is true at 12:25 only', () => {
      expect(isChristmasTime(12, 25)).toBeTrue();
      expect(isChristmasTime(12, 20)).toBeFalse();
      expect(isChristmasTime(13, 25)).toBeFalse();
    });
  });
});
